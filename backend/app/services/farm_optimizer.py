"""Searches for farm layouts: the same turbines in five regular patterns, at
every spacing, turned every way, either on open land or inside a drawn site.
Returns every candidate, so the page can change the wake limit without asking
again. Positions are metres from the pin: x east, y north. Turns are clockwise.
"""
import math
import time

import numpy as np

from app.services.pywake_calc import WAKE_MODELS, WD, WS_MAX, WS_MIN, WS_STEP, build_site, build_wf_model

HOURS = 8760
WS = np.arange(WS_MIN, WS_MAX + 1, WS_STEP)
MAX_TURBINES = 60
MIN_SPACING = 3.0
SPACINGS = np.arange(3, 10.01, 0.5)
# Distance between rows over distance within a row, and how far every other row is shifted.
PATTERNS = {
    'square': (1.0, 0.0),
    'staggered': (1.0, 0.5),
    'stretched': (1.5, 0.0),
    'stretched2': (2.0, 0.0),
    'row': (1.0, 0.0),
}
# Inside a site every angle is a separate layout, so first try a few, roughly.
SITE_TURNS = np.arange(0, 180, 15)
# Big farms take longest, so they start from half the angles.
MANY = 30
ROUGH_WD, ROUGH_WS = np.arange(0, 360, 3), np.arange(WS_MIN, WS_MAX + 1, 2)


def turbine_count(target_mw, rated_kw):
    return max(1, int(math.floor(target_mw * 1000 / rated_kw + 0.5)))


class Farm:
    """One turbine model in one place's wind."""

    def __init__(self, resource, wind_turbine, wake_model, ti):
        self.site = build_site(resource, ti=ti)
        self.model = build_wf_model(wake_model, self.site, wind_turbine)
        self.rho = resource['airDensity']
        self.diameter = float(wind_turbine.diameter())
        self.chance = self._chance(WD, WS)
        self.one_gwh = float(self.energy(self.power(np.zeros((1, 2)))))
        self.rough = {}

    def _chance(self, wd, ws):
        wind = self.site.local_wind(x=np.zeros(1), y=np.zeros(1), h=np.full(1, 100.0), wd=wd, ws=ws)
        return np.asarray(wind.P_ilk).reshape(len(wd), len(ws))

    def power(self, xy, wd=WD, ws=WS):
        """Farm power in W by [direction][speed]."""
        return self.model(xy[:, 0], xy[:, 1], wd=wd, ws=ws, Air_density=self.rho).Power.values.sum(axis=0)

    def energy(self, power):
        return (power * self.chance).sum() * HOURS / 1e9

    def loss(self, xy):
        return 100 * (1 - self.energy(self.power(xy)) / (self.one_gwh * len(xy)))

    def rough_loss(self, xy):
        if not self.rough:
            chance = self._chance(ROUGH_WD, ROUGH_WS)
            alone = (self.power(np.zeros((1, 2)), ROUGH_WD, ROUGH_WS) * chance).sum()
            self.rough = {'chance': chance, 'alone': alone}
        made = (self.power(xy, ROUGH_WD, ROUGH_WS) * self.rough['chance']).sum()
        return 100 * (1 - made / (self.rough['alone'] * len(xy)))

    def loss_by_turn(self, xy):
        """Loss with the farm turned by 0 to 359 degrees. Turning the farm one way
        is the same as turning the wind the other way, so PyWake runs once."""
        power, chance = np.fft.rfft(self.power(xy), axis=0), np.fft.rfft(self.chance, axis=0)
        made = np.fft.irfft((np.conj(power) * chance).sum(axis=1), n=len(WD)) * HOURS / 1e9
        return 100 * (1 - made / (self.one_gwh * len(xy)))


# --- geometry -------------------------------------------------------------

def turned(xy, degrees):
    a = math.radians(degrees)
    c, s = math.cos(a), math.sin(a)
    return np.column_stack([xy[:, 0] * c + xy[:, 1] * s, xy[:, 1] * c - xy[:, 0] * s])


def polygon_area(corners):
    x, y = np.asarray(corners, dtype=float).T
    return abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))) / 2


def _edge_distance(xy, corners):
    a, b = corners, np.roll(corners, -1, axis=0)
    ab = b - a
    ap = xy[:, None, :] - a[None]
    along = np.clip((ap * ab).sum(axis=2) / np.maximum((ab ** 2).sum(axis=1), 1e-9), 0, 1)
    return np.hypot(*(ap - along[..., None] * ab).transpose(2, 0, 1)).min(axis=1)


def _within(xy, corners):
    a, b = corners, np.roll(corners, -1, axis=0)
    x, y = xy[:, :1], xy[:, 1:]
    crosses = (a[:, 1] > y) != (b[:, 1] > y)
    rise = np.where(b[:, 1] == a[:, 1], 1.0, b[:, 1] - a[:, 1])
    return (crosses & (x < a[:, 0] + (y - a[:, 1]) * (b[:, 0] - a[:, 0]) / rise)).sum(axis=1) % 2 == 1


def allowed(xy, corners, setback):
    """Which positions are inside the site and far enough from its edge."""
    if not len(xy):
        return np.zeros(0, dtype=bool)
    ok = _within(xy, corners)
    ok[ok] = _edge_distance(xy[ok], corners) >= setback
    return ok


def hull(xy):
    """Convex outline, anticlockwise (monotone chain)."""
    points = sorted(map(tuple, np.asarray(xy, dtype=float)))
    if len(points) < 3:
        return np.array(points)

    def half(run):
        out = []
        for p in run:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) <= (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]):
                out.pop()
            out.append(p)
        return out[:-1]

    return np.array(half(points) + half(points[::-1]))


def land_m2(xy, setback, corners=None):
    """Area of the outline around the turbines plus the setback, inside the site."""
    outline = hull(xy)
    around = np.hypot(*(np.roll(outline, -1, axis=0) - outline).T).sum()
    area = polygon_area(outline) + around * setback + math.pi * setback ** 2
    if corners is None or len(outline) < 2:
        return area
    # A site with a notch can cut into the outline. Measure the part that is left.
    low, high = outline.min(axis=0) - setback, outline.max(axis=0) + setback
    n = 80
    gx, gy = (np.linspace(low[i], high[i], 2 * n + 1)[1::2] for i in (0, 1))
    grid = np.array(np.meshgrid(gx, gy)).reshape(2, -1).T
    used = _within(grid, outline) | (_edge_distance(grid, outline) <= setback)
    inside = _within(grid[used], corners).mean() if used.any() else 1.0
    return area * float(inside)


def extent(xy, setback):
    """Longer and shorter side of the farm along its rows, setback included."""
    size = xy.max(axis=0) - xy.min(axis=0) + 2 * setback
    return float(size.max()), float(size.min())


# --- patterns -------------------------------------------------------------

def _steps(pattern, spacing):
    """Distance within a row and between rows for the same land per turbine."""
    ratio, shift = PATTERNS[pattern]
    return spacing / math.sqrt(ratio), spacing * math.sqrt(ratio), shift


def _columns(count, within, between):
    """Turbines per row that make a block about as long as wide, with few gaps."""
    best = max(1, round(math.sqrt(count * between / within)))
    most = math.ceil(count / 2)  # at least two rows
    options = {min(max(2, c), most) for c in (best - 1, best, best + 1)}

    def worth(columns):
        shape = columns * within / (math.ceil(count / columns) * between)
        return max(shape, 1 / shape) > 2, -count % columns, abs(columns - best)
    return min(options, key=worth)


def block(pattern, spacing, count):
    """`count` turbines around (0, 0), in rotor diameters, rows running east."""
    within, between, shift = _steps(pattern, spacing)
    columns = count if pattern == 'row' else _columns(count, within, between)
    return arrange(within, between, shift, count, columns)


def arrange(within, between, shift, count, columns):
    i = np.arange(count)
    xy = np.column_stack([(i % columns + (i // columns % 2) * shift) * within, i // columns * between]).astype(float)
    return xy - (xy.max(axis=0) + xy.min(axis=0)) / 2


def fit(pattern, spacing, turn, count, diameter, corners, setback):
    """The pattern laid over the site, cut to `count` turbines, or None."""
    return fit_grid(_steps(pattern, spacing), pattern == 'row', turn, count, diameter, corners, setback)


def fit_grid(steps, single, turn, count, diameter, corners, setback):
    """Tries a few shifts of the grid and keeps the turbines closest together."""
    within, between, shift = steps
    within, between, shift = within * diameter, between * diameter, shift * within * diameter
    if single:
        between = diameter
    site = turned(corners, -turn)
    low, high = site.min(axis=0) + setback, site.max(axis=0) - setback
    if (high < low).any():
        return None
    for dy in ((0.0,) if single else (0.5, 0.0, 0.25, 0.75)):
        for dx in (0.5, 0.0, 0.25, 0.75):
            x = np.arange(low[0] - (1 - dx) * within, high[0] + within, within)
            y = np.arange(low[1] + dy * between - (between if dy else 0), high[1] + 1e-6, between)
            if len(x) * len(y) < count:
                continue
            gx, gy = np.meshgrid(x, y)
            gx = gx + (np.arange(len(y)) % 2)[:, None] * shift
            xy = np.column_stack([gx.ravel(), gy.ravel()])
            row = np.repeat(np.arange(len(y)), len(x))
            ok = allowed(xy, site, setback)
            if ok.sum() < count:
                continue
            xy, row = xy[ok], row[ok]
            if single:
                per_row = np.bincount(row)
                if per_row.max() < count:
                    continue
                # The middle one of the rows that are long enough.
                fits = np.flatnonzero(per_row >= count)
                xy = xy[row == fits[len(fits) // 2]]
            middle = (xy.max(axis=0) + xy.min(axis=0)) / 2
            far = np.abs(xy - xy[np.abs(xy - middle).max(axis=1).argmin()]).max(axis=1)
            return turned(xy[np.argsort(far, kind='stable')[:count]], turn)
    return None


def most_that_fit(diameter, corners, setback):
    """Largest number of turbines any pattern holds at the closest spacing."""
    best = 0
    for pattern in ('square', 'staggered'):
        for turn in SITE_TURNS:
            low, high = best, MAX_TURBINES + 1
            while high - low > 1:
                middle = (low + high) // 2
                if fit(pattern, MIN_SPACING, turn, middle, diameter, corners, setback) is None:
                    high = middle
                else:
                    low = middle
            best = low
    return best


# --- search ---------------------------------------------------------------

def _spacings(pattern):
    return [float(s) for s in SPACINGS if _steps(pattern, s)[0] >= MIN_SPACING - 1e-9]


def _option(farm, pattern, spacing, turn, xy, loss, setback, corners=None):
    within, between, _shift = _steps(pattern, spacing)
    long_m, short_m = extent(turned(xy, -turn), setback)
    return {
        'pattern': pattern, 'spacingD': spacing,
        'withinD': round(within, 2), 'betweenD': None if pattern == 'row' else round(between, 2),
        'turnDeg': int(turn), 'lossPct': round(max(0.0, float(loss)), 3),
        'landKm2': round(land_m2(xy, setback, corners) / 1e6, 4),
        'longM': round(long_m), 'shortM': round(short_m),
        'layout': [{'x': round(float(x), 1), 'y': round(float(y), 1)} for x, y in xy],
    }


def _patterns(count):
    return ['row'] if count <= 2 else list(PATTERNS)


def open_land(farm, count, setback):
    """Every pattern and spacing at its best angle, without a boundary."""
    out = []
    for pattern in _patterns(count):
        for spacing in _spacings(pattern):
            xy = block(pattern, spacing, count) * farm.diameter
            losses = farm.loss_by_turn(xy)
            # Symmetric farms repeat, so take the first of equal angles.
            turn = int(np.flatnonzero(losses <= losses.min() + 1e-6)[0])
            out.append(_option(farm, pattern, spacing, turn, turned(xy, turn), losses[turn], setback))
            if count == 1:
                return out
    return out


def in_site(farm, count, setback, corners):
    """The same inside a drawn site. The land used need not be all of it."""
    out = []
    for pattern in _patterns(count):
        for spacing in _spacings(pattern):
            tried = {}

            def attempt(turn):
                xy = fit(pattern, spacing, turn, count, farm.diameter, corners, setback)
                if xy is not None:
                    tried[turn] = (farm.rough_loss(xy), xy)

            many = count > MANY
            for turn in SITE_TURNS[::2] if many else SITE_TURNS:
                attempt(int(turn))
            if many and not tried:
                for turn in SITE_TURNS[1::2]:
                    attempt(int(turn))
            if not tried:
                continue
            for step in (10, 5) if many else (5,):
                best = min(tried, key=lambda t: tried[t][0])
                for turn in (best - step, best + step):
                    attempt(turn % 180)
            turn = min(tried, key=lambda t: tried[t][0])
            xy = tried[turn][1]
            out.append(_option(farm, pattern, spacing, turn, xy, farm.loss(xy), setback, corners))
            if count == 1:
                return out
    return out


def search(resource, wind_turbine, spec, wake_model, ti, target_mw, setback, corners=None):
    """All layouts of one turbine model for the wanted MW."""
    farm = Farm(resource, wind_turbine, wake_model, ti)
    count = turbine_count(target_mw, spec['ratedKw'])
    result = {
        'spec': spec, 'count': count, 'mw': round(count * spec['ratedKw'] / 1000, 3),
        'oneGwh': round(farm.one_gwh, 4), 'meanWs': resource['meanWindSpeed'], 'setbackM': round(setback, 1),
        'options': [], 'mostInSite': None,
    }
    if count > MAX_TURBINES:
        return result
    if corners is None:
        return {**result, 'options': open_land(farm, count, setback)}
    options = in_site(farm, count, setback, corners)
    if not options:
        result['mostInSite'] = most_that_fit(farm.diameter, corners, setback)
    return {**result, 'options': options}


# --- why this layout, and making it better ---------------------------------

MAP_STEPS = [3, 4, 5, 6, 7, 8, 9, 10]


def around(farm, pattern, spacing, turn, count, setback, corners=None):
    """What happens to one layout when its spacing or its angle changes.

    The map holds loss by [distance between rows][distance within a row]. On
    open land each cell stands at its own best angle, in a site at `turn`."""
    d = farm.diameter
    within, between, shift = _steps(pattern, spacing)
    columns = _columns(count, within, between) if pattern != 'row' else count
    cells = None
    if pattern != 'row':
        cells = []
        for b in MAP_STEPS:
            row = []
            for w in MAP_STEPS:
                if corners is None:
                    xy = arrange(w, b, shift, count, columns) * d
                    loss = farm.loss_by_turn(xy).min()
                else:
                    xy = fit_grid((w, b, shift), False, turn, count, d, corners, setback)
                    loss = None if xy is None else farm.loss(xy)
                row.append(None if loss is None else {
                    'lossPct': round(max(0.0, float(loss)), 2),
                    'landKm2': round(land_m2(xy, setback, corners) / 1e6, 3),
                })
            cells.append(row)
    if corners is None:
        turns = [{'turnDeg': t, 'lossPct': round(max(0.0, float(v)), 3)}
                 for t, v in enumerate(farm.loss_by_turn(block(pattern, spacing, count) * d))]
    else:
        turns = []
        for t in sorted({*range(0, 180, 10), int(turn)}):
            xy = fit(pattern, spacing, t, count, d, corners, setback)
            turns.append({'turnDeg': t, 'lossPct': None if xy is None else round(max(0.0, farm.loss(xy)), 3)})
    return {'steps': MAP_STEPS, 'cells': cells, 'turns': turns}


def improve(farm, xy, home, corners, setback, whole_site, round_no, seconds):
    """Moves one turbine at a time for a few seconds and keeps what helps.
    Turbines stay inside the outline of `home`, so the farm needs no more land,
    or anywhere in the drawn site when `whole_site` is set."""
    count, d = len(xy), farm.diameter
    outline = hull(home)
    rng = np.random.default_rng(round_no)
    reach = d * max(0.3, 4 * 0.75 ** round_no)
    # Every third degree, a different third each round, so no angle is favoured.
    # Big farms also skip wind speeds, to fit more moves in a round. Skipping
    # more directions than this gives gains that vanish in the full check.
    wd, ws = np.arange(round_no % 3, 360, 3), ROUGH_WS if count > 20 else WS
    chance = farm._chance(wd, ws)

    def made(p):
        return (farm.power(p, wd, ws) * chance).sum()

    def may_stand(p):
        if whole_site and corners is not None:
            return allowed(p, corners, setback)[0]
        inside = _within(p, outline)[0] or _edge_distance(p, outline)[0] < 1
        return inside and (corners is None or allowed(p, corners, max(0.0, setback - 1))[0])

    frame = corners if whole_site and corners is not None else outline
    low, high = frame.min(axis=0), frame.max(axis=0)
    best, now, tries, kept = made(xy), xy.copy(), 0, 0
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        i = rng.integers(count)
        # Mostly small steps; now and then a jump anywhere, to leave a dead end.
        spot = rng.uniform(low, high) if rng.random() < 0.15 else now[i] + rng.normal(0, reach, 2)
        others = np.delete(now, i, axis=0)
        if np.hypot(*(others - spot).T).min() < MIN_SPACING * d or not may_stand(spot[None]):
            continue
        tries += 1
        trial = now.copy()
        trial[i] = spot
        energy = made(trial)
        if energy > best:
            best, now, kept = energy, trial, kept + 1
    before, after = farm.loss(xy), farm.loss(np.round(now, 1))
    if after >= before:
        now, after, kept = xy, before, 0
    return {
        'layout': [{'x': round(float(x), 1), 'y': round(float(y), 1)} for x, y in now],
        'startLossPct': round(max(0.0, before), 3), 'lossPct': round(max(0.0, after), 3),
        'landKm2': round(land_m2(now, setback, corners) / 1e6, 4), 'tries': tries, 'kept': kept,
    }


def check(resource, wind_turbine, ti, xy):
    """Loss of one layout under every wake model, %."""
    return {m: round(max(0.0, Farm(resource, wind_turbine, m, ti).loss(xy)), 2) for m in WAKE_MODELS}
