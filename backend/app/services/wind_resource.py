"""Wind resource fetch + climatology, backed by the Open-Meteo historical
archive: a free, no-key, point-queryable source of hourly
weather data. Free use is non-commercial and limited per IP address, and a
request for several years counts as many calls, so raw data is cached.

No model is named in the request, so Open-Meteo picks one. For 2021 to 2023 that
is ECMWF's IFS at 9 km (checked 2026-12-19: identical to models=ecmwf_ifs). IFS
starts in 2017, so earlier years would come from ERA5: change the labels too.
"""
import functools

import numpy as np
import pandas as pd
import requests

from scipy.stats import weibull_min

ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive'

N_SECTORS = 16
SECTOR_WIDTH = 360 / N_SECTORS
TIMESERIES_DAYS = 30

STANDARD_DENSITY = 1.225  # kg/m3, the air that power curves are given for
R_DRY = 287.05
GRAVITY = 9.80665
LAPSE = 0.0065  # K/m

# Anchor to a fixed recent complete year so
# results are deterministic and cacheable.
DEFAULT_END_YEAR = 2023


class WeatherError(Exception):
    """The wind-data service can't answer; the message is shown to the user."""


# Each entry holds several years of hourly values (a few MB), so keep few.
@functools.lru_cache(maxsize=16)
def _fetch_raw(lat, lon, start_date, end_date):
    try:
        r = _request(lat, lon, start_date, end_date)
    except requests.RequestException as e:
        raise WeatherError("Can't reach the wind-data service (Open-Meteo). Try again in a few minutes.") from e
    if r.status_code == 429:
        raise WeatherError(_limit_message(r))
    if not r.ok:
        raise WeatherError(f'The wind-data service (Open-Meteo) answered with an error ({r.status_code}). Try again later.')
    try:
        data = r.json()
        data['hourly']['wind_speed_100m']
    except (ValueError, KeyError, TypeError) as e:
        raise WeatherError('The wind-data service (Open-Meteo) sent an unreadable answer. Try again later.') from e
    return data


def _limit_message(r):
    try:
        reason = str(r.json().get('reason', '')).lower()
    except (ValueError, AttributeError):
        reason = ''
    when = next((text for key, text in (('minut', 'in a minute'), ('hour', 'in an hour'), ('da', 'tomorrow')) if key in reason), 'later')
    return f'The free wind-data service (Open-Meteo) has reached its request limit. Try again {when}.'


def _request(lat, lon, start_date, end_date):
    return requests.get(ARCHIVE_URL, params={
        'latitude': lat, 'longitude': lon,
        'start_date': start_date, 'end_date': end_date,
        'hourly': 'wind_speed_10m,wind_direction_10m,wind_speed_100m,wind_direction_100m,'
                  'temperature_2m,surface_pressure',
        'wind_speed_unit': 'ms',
        'timezone': 'UTC',
    }, timeout=30)


def _shear_extrapolate(ws10, ws100, target_height):
    """Power-law wind shear: ws(h) = ws_ref * (h/h_ref)^alpha, alpha fit
    per-timestep from the 10m/100m pair and clamped to a physically
    sane range so near-zero low-level readings don't blow up the fit."""
    with np.errstate(divide='ignore', invalid='ignore'):
        alpha = np.log(ws100 / ws10) / np.log(100 / 10)
    alpha = np.nan_to_num(alpha, nan=0.14, posinf=0.4, neginf=0.05)
    alpha = np.clip(alpha, 0.05, 0.4)
    ref_h, ref_ws = (100.0, ws100) if target_height >= 55 else (10.0, ws10)
    ws_hub = ref_ws * (target_height / ref_h) ** alpha
    return ws_hub, alpha


def _weibull_fit(speeds):
    speeds = speeds[speeds > 0.5]
    if len(speeds) < 20:
        return 6.0, 2.0
    k, _loc, a = weibull_min.fit(speeds, floc=0)
    k = float(np.clip(k, 1.0, 4.0))
    a = float(np.clip(a, 0.5, 40.0))
    return a, k


def _air_density(hourly, hub_height_m):
    """Mean air density at hub height, kg/m3, from ground temperature and pressure."""
    try:
        kelvin = np.array(hourly['temperature_2m'], dtype=float) + 273.15
        pascal = np.array(hourly['surface_pressure'], dtype=float) * 100
    except KeyError:
        return STANDARD_DENSITY
    hub_kelvin = kelvin - LAPSE * hub_height_m
    hub_pascal = pascal * np.exp(-GRAVITY * hub_height_m / (R_DRY * (kelvin + hub_kelvin) / 2))
    rho = hub_pascal / (R_DRY * hub_kelvin)
    rho = rho[np.isfinite(rho)]
    return round(float(rho.mean()), 3) if len(rho) else STANDARD_DENSITY


def hourly_wind(lat, lon, hub_height_m, years=3, end_year=DEFAULT_END_YEAR):
    """Every hour at hub height: a table of ws and wd by UTC time, the shear
    exponents, and the mean air density."""
    start_year = end_year - years + 1
    raw = _fetch_raw(round(lat, 3), round(lon, 3), f'{start_year}-01-01', f'{end_year}-12-31')

    hourly = raw['hourly']
    idx = pd.to_datetime(hourly['time'])
    ws10 = np.array(hourly['wind_speed_10m'], dtype=float)
    wd10 = np.array(hourly['wind_direction_10m'], dtype=float)
    ws100 = np.array(hourly['wind_speed_100m'], dtype=float)
    wd100 = np.array(hourly['wind_direction_100m'], dtype=float)

    ws_hub, alpha = _shear_extrapolate(ws10, ws100, hub_height_m)
    # Direction barely changes with height over this range — use the 100m
    # reading when available (closer to typical hub heights), else 10m.
    wd_hub = np.where(np.isnan(wd100), wd10, wd100)

    df = pd.DataFrame({'ws': ws_hub, 'wd': wd_hub % 360}, index=idx).dropna()
    if df.empty:
        raise WeatherError('There is no wind data for this location. Choose another point.')
    return df, alpha, _air_density(hourly, hub_height_m)


def sector_of(wd):
    return (np.floor((wd + SECTOR_WIDTH / 2) / SECTOR_WIDTH) % N_SECTORS).astype(int)


def get_wind_resource(lat, lon, hub_height_m, years=3, end_year=DEFAULT_END_YEAR):
    """Fetch `years` of hourly wind data at (lat, lon), extrapolate to
    hub height, and return a wind-rose/Weibull climatology plus a trailing
    time-series window for plotting."""
    start_year = end_year - years + 1
    df, alpha, air_density = hourly_wind(lat, lon, hub_height_m, years, end_year)

    mean_ws = float(df['ws'].mean())
    overall_a, overall_k = _weibull_fit(df['ws'].to_numpy())

    sector_idx = sector_of(df['wd'].to_numpy())
    n_total = len(df)
    sectors = []
    for s in range(N_SECTORS):
        mask = sector_idx == s
        n_s = int(mask.sum())
        speeds_s = df['ws'].to_numpy()[mask]
        a_s, k_s = _weibull_fit(speeds_s) if n_s >= 20 else (overall_a, overall_k)
        sectors.append({
            'dirDeg': round(s * SECTOR_WIDTH, 1),
            'freqPct': round(100 * n_s / n_total, 2) if n_total else 0,
            'meanWs': round(float(speeds_s.mean()), 2) if n_s else 0,
            'weibullA': round(a_s, 3),
            'weibullK': round(k_s, 3),
        })

    cutoff = df.index.max() - pd.Timedelta(days=TIMESERIES_DAYS)
    tail = df[df.index > cutoff]
    t0 = tail.index[0]
    time_days = ((tail.index - t0).total_seconds() / 86400.0).round(4).tolist()

    return {
        'hubHeightM': hub_height_m,
        'dataYears': [start_year, end_year],
        'meanWindSpeed': round(mean_ws, 2),
        'weibullA': round(overall_a, 3),
        'weibullK': round(overall_k, 3),
        'shearExponent': round(float(np.mean(alpha)), 3),
        'airDensity': air_density,
        'sectors': sectors,
        'timeseries': {
            'timeDays': time_days,
            'ws': tail['ws'].round(2).tolist(),
            'wd': tail['wd'].round(1).tolist(),
        },
    }
