"""When one turbine makes its energy, from the real hours behind the Weibull
fit, and how the catalog turbines compare at the same site."""
import numpy as np
import pandas as pd

from app.services.pywake_calc import annual_energy_gwh
from app.services.wind_resource import N_SECTORS, get_wind_resource, hourly_wind, sector_of
from app.services.wind_turbines import PRESETS, build_turbine_from_spec

HOURS_PER_YEAR = 8760
DURATION_POINTS = 101


def _solar_time(index, lon, first_year, last_year):
    """UTC moved to local solar time. The few hours pushed out of the first or
    last year go to the other end, so every year keeps all its hours."""
    t = index + pd.Timedelta(hours=round(lon / 15))
    start, end = pd.Timestamp(first_year, 1, 1), pd.Timestamp(last_year + 1, 1, 1)
    t = t.where(t < end, t - (end - start))
    return t.where(t >= start, t + (end - start))


def _rounded(values, digits):
    return [None if not np.isfinite(v) else round(float(v), digits) for v in values]


def _daily(df, year):
    days = pd.date_range(f'{year}-01-01', f'{year}-12-31')
    g = df[df.index.year == year]
    by_day = g.groupby(g.index.normalize())
    east, north = by_day['east'].mean().reindex(days), by_day['north'].mean().reindex(days)
    return {
        'ws': _rounded(by_day['ws'].mean().reindex(days), 2),
        'wd': _rounded(np.degrees(np.arctan2(east, north)) % 360, 0),
        'powerKw': _rounded(by_day['kw'].mean().reindex(days), 1),
    }


def _compare(lat, lon, years, spec):
    entries = [(meta['label'], {'kind': 'preset', 'name': name}) for name, meta in PRESETS.items()]
    if spec['kind'] != 'preset':
        entries.append((spec.get('name') or 'Custom turbine', spec))
    out = []
    for label, entry in entries:
        wt, t, _curve = build_turbine_from_spec(entry)
        gwh = annual_energy_gwh(get_wind_resource(lat, lon, t['hubHeightM'], years=years), wt)
        out.append({
            'label': str(label), 'aepGwh': round(gwh, 4), 'ratedKw': t['ratedKw'], 'hubHeightM': t['hubHeightM'],
            'capacityFactorPct': round(100 * gwh * 1e6 / (t['ratedKw'] * HOURS_PER_YEAR), 2),
            'chosen': entry == {'kind': 'preset', 'name': spec.get('name')} if spec['kind'] == 'preset' else entry is spec,
        })
    return sorted(out, key=lambda r: -r['capacityFactorPct'])


def site_details(lat, lon, years, resource, spec):
    """Energy (MWh) is scaled so that an average year equals the Weibull AEP
    shown as the headline. Daily power and the duration curve are the plain
    hours: scaling could push them above rated power."""
    first, last = resource['dataYears']
    wt, turbine, _curve = build_turbine_from_spec(spec)
    df, _alpha, _rho = hourly_wind(lat, lon, resource['hubHeightM'], years=years)
    df.index = _solar_time(df.index, lon, first, last)
    angle = np.radians(df['wd'])
    df['east'], df['north'] = np.sin(angle), np.cos(angle)
    kw = np.asarray(wt.power(df['ws'].to_numpy(), Air_density=resource['airDensity']), dtype=float) / 1000
    df['kw'] = kw

    all_years = list(range(first, last + 1))
    aep_mwh = annual_energy_gwh(resource, wt) * 1000
    hourly_mwh = kw.sum() / 1000 / len(all_years)
    scale = aep_mwh / hourly_mwh if hourly_mwh > 0 else 1.0
    year, month, hour = df.index.year, df.index.month - 1, df.index.hour

    month_hour = np.zeros((12, 24))
    np.add.at(month_hour, (month, hour), kw * scale / 1000 / len(all_years))
    monthly = np.zeros((len(all_years), 12))
    np.add.at(monthly, (year - first, month), kw * scale / 1000)
    directions = np.zeros((12, N_SECTORS))
    np.add.at(directions, (month, sector_of(df['wd'].to_numpy())), 1)
    directions *= 100 / np.maximum(directions.sum(axis=1, keepdims=True), 1)

    rated = turbine['ratedKw']
    stopped = kw <= 0.001 * rated
    full = kw >= 0.99 * rated
    storm = stopped & (df['ws'].to_numpy() > turbine['ratedMs'])

    def hours(mask):
        return round(float(mask.mean()) * HOURS_PER_YEAR)

    return {
        'years': all_years,
        'utcOffsetH': round(lon / 15),
        'energyScale': round(scale, 4),
        'monthHourMwh': np.round(month_hour, 4).tolist(),
        'monthlyMwh': np.round(monthly, 3).tolist(),
        'dirByMonthPct': np.round(directions, 2).tolist(),
        'daily': [_daily(df, y) for y in all_years],
        'duration': {
            'powerKw': np.round(np.quantile(kw, np.linspace(1, 0, DURATION_POINTS)), 1).tolist(),
            'calmHours': hours(stopped & ~storm),
            'stormHours': hours(storm),
            'fullHours': hours(full),
            'partHours': hours(~stopped & ~full),
        },
        'comparison': _compare(lat, lon, years, spec),
    }
