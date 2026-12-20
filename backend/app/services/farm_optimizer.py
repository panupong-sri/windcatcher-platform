"""Searches for farm layouts: the same turbines in five regular patterns, at
every spacing, turned every way, either on open land or inside a drawn site.
Returns every candidate, so the page can change the wake limit without asking
again. Positions are metres from the pin: x east, y north. Turns are clockwise.
"""
import math
import time
from functools import lru_cache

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
# Inside a site every angle is a separate layout. A quick formula ranks them,
# and PyWake, some 30 times slower, decides between the most promising.
SITE_TURNS = np.arange(0, 180, 5)
PROMISING = 5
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
        self.guess = None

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

    def guess_loss(self, xy):
        """A number that rises with the wake loss, for ranking layouts only: one
        wake shape for every model and speed, power as the cube of the wind."""
        if not self.guess:
            wd = np.arange(0, 360, 5)
            a = np.radians(270 - wd)
            chance = self._chance(wd, WS).sum(axis=1)
            self.guess = (np.cos(a)[:, None], np.sin(a)[:, None], chance / chance.sum())
        c, s, chance = self.guess
        n = len(xy)
        x, y = (xy / self.diameter).T
        i, j = np.triu_indices(n, 1)
        dx, dy = x[j] - x[i], y[j] - y[i]
        down, cross = c * dx + s * dy, c * dy - s * dx
        away = np.abs(down)
        width = 0.5 + 0.05 * away
        deficit = 0.55 * (0.5 / width) ** 2 * np.exp(-0.5 * (cross / (0.8 * width)) ** 2) * (away > 0.5)
        hit = np.where(down > 0, j, i) + np.arange(len(c))[:, None] * n
        squares = np.bincount(hit.ravel(), (deficit ** 2).ravel(), n * len(c)).reshape(len(c), n)
        return 1 - float(chance @ ((1 - np.minimum(np.sqrt(squares), 1)) ** 3).mean(axis=1))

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


def land_used_km2(xy, setback, corners=None):
    """Land of any layout. Turbines placed outside the site use land there too."""
    if corners is not None and not _within(xy, corners).all():
        corners = None
    return round(land_m2(xy, setback, corners) / 1e6, 4)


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
    if single:
        return _fit_row(steps[0] * diameter, turn, count, diameter, corners, setback)
    places = _places(steps, float(turn), diameter, tuple(map(tuple, np.asarray(corners, dtype=float))), setback)
    return next((xy[:count].copy() for xy in places if len(xy) >= count), None)


def _grid(x, y, shift):
    """Positions and their rows, every other row moved sideways by `shift`."""
    gx, gy = np.meshgrid(x, y)
    gx = gx + (np.arange(len(y)) % 2)[:, None] * shift
    return np.column_stack([gx.ravel(), gy.ravel()]), np.repeat(np.arange(len(y)), len(x))


def _from_middle(xy):
    """Nearest to the most central turbine first, so that any number of them is a compact block."""
    middle = (xy.max(axis=0) + xy.min(axis=0)) / 2
    far = np.abs(xy - xy[np.abs(xy - middle).max(axis=1).argmin()]).max(axis=1)
    return xy[np.argsort(far, kind='stable')]


@lru_cache(maxsize=4096)
def _places(steps, turn, diameter, corners, setback):
    """What each shift of a grid holds, up to the most this page handles. Kept
    because a search asks for the same grid with many numbers of turbines.
    A shift that holds no more than one before it would never be used."""
    within, between, shift = (v * diameter for v in (steps[0], steps[1], steps[2] * steps[0]))
    site = turned(np.array(corners), -turn)
    low, high = site.min(axis=0) + setback, site.max(axis=0) - setback
    out, most = [], 0
    if (high < low).any():
        return out
    for dy in (0.5, 0.0, 0.25, 0.75):
        for dx in (0.5, 0.0, 0.25, 0.75):
            x = np.arange(low[0] - (1 - dx) * within, high[0] + within, within)
            y = np.arange(low[1] + dy * between - (between if dy else 0), high[1] + 1e-6, between)
            xy, _row = _grid(x, y, shift)
            xy = xy[allowed(xy, site, setback)]
            if len(xy) > most:
                most = len(xy)
                out.append(turned(_from_middle(xy)[:MAX_TURBINES], turn))
            if most >= MAX_TURBINES:
                return out
    return out


def _fit_row(within, turn, count, diameter, corners, setback):
    site = turned(corners, -turn)
    low, high = site.min(axis=0) + setback, site.max(axis=0) - setback
    if (high < low).any() or high[0] - low[0] < (count - 1) * within:
        return None
    for dx in (0.5, 0.0, 0.25, 0.75):
        x = np.arange(low[0] - (1 - dx) * within, high[0] + within, within)
        xy, row = _grid(x, np.arange(low[1], high[1] + 1e-6, diameter), 0)
        ok = allowed(xy, site, setback)
        per_row = np.bincount(row[ok], minlength=1)
        if per_row.max() >= count:
            # The middle one of the rows that are long enough.
            fits = np.flatnonzero(per_row >= count)
            return turned(_from_middle(xy[ok & (row == fits[len(fits) // 2])])[:count], turn)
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


def _turns(farm, pattern, spacing, count, setback, corners):
    """The most promising angles for a pattern inside the site, best guess first: [(guess, turn, positions)]."""
    out = []
    for turn in SITE_TURNS:
        xy = fit(pattern, spacing, int(turn), count, farm.diameter, corners, setback)
        if xy is not None:
            out.append((farm.guess_loss(xy), int(turn), xy))
    return sorted(out, key=lambda t: t[0])[:PROMISING]


def _best_turn(farm, turns):
    """The angle PyWake likes best: (turn, positions)."""
    _guess, turn, xy = min(turns, key=lambda t: farm.rough_loss(t[2]))
    return turn, xy


def in_site(farm, count, setback, corners):
    """The same inside a drawn site. The land used need not be all of it."""
    out = []
    for pattern in _patterns(count):
        for spacing in _spacings(pattern):
            turns = _turns(farm, pattern, spacing, count, setback, corners)
            if not turns:
                continue
            turn, xy = _best_turn(farm, turns)
            out.append(_option(farm, pattern, spacing, turn, xy, farm.loss(xy), setback, corners))
            if count == 1:
                return out
    return out


# --- the most a site can hold ---------------------------------------------

# Wider spacing loses less, so only the widest few that fit are worth trying.
WIDEST = 3
# The chart of MW against the wake loss limit covers these limits, %.
LIMIT_LOW, LIMIT_HIGH = 4, 12


def least_loss(farm, count, setback, corners):
    """Roughly the lowest loss of `count` turbines in the site, or None if they don't fit."""
    if count == 1:
        return 0.0 if fit('row', MIN_SPACING, 0, 1, farm.diameter, corners, setback) is not None else None
    ways = []
    for pattern in _patterns(count):
        tried = 0
        for spacing in reversed(_spacings(pattern)):
            turns = _turns(farm, pattern, spacing, count, setback, corners)
            if not turns:
                continue
            ways.extend((guess, xy, turns) for guess, _turn, xy in turns)
            tried += 1
            if tried == WIDEST:
                break
    if not ways:
        return None
    ways = sorted(ways, key=lambda w: w[0])[:2 * PROMISING]
    _guess, _xy, turns = min(ways, key=lambda w: farm.rough_loss(w[1]))
    # Finish like `in_site`, so that its search finds this layout too.
    return max(0.0, float(farm.loss(_best_turn(farm, turns)[1])))


def most_under(farm, limit, setback, corners, seconds=25):
    """The most turbines the site holds with at most `limit` % wake loss.

    Loss rises with the number of turbines, though not perfectly smoothly, so
    halving finds the answer to within about one turbine. Other limits are only
    narrowed down, and only while there is time left."""
    fits = most_that_fit(farm.diameter, corners, setback)
    if not fits:
        return {'fits': 0, 'count': 0, 'lossPct': 0.0, 'tried': []}
    end = time.monotonic() + seconds
    losses = {1: 0.0}

    def halve(wanted, near, late=None):
        low = max((c for c, v in losses.items() if v is not None and v <= wanted), default=1)
        high = min((c for c, v in losses.items() if c > low and (v is None or v > wanted)), default=fits + 1)
        while high - low > near and (late is None or time.monotonic() < late):
            # The largest farm is often the answer on a big site, so ask for it first.
            count = fits if high == fits + 1 else (low + high) // 2
            losses[count] = least_loss(farm, count, setback, corners)
            if losses[count] is not None and losses[count] <= wanted:
                low = count
            else:
                high = count
        return low

    count = halve(limit, 1)
    for other in (LIMIT_HIGH, LIMIT_LOW):
        halve(other, max(1, count // 10), end)
    return {
        'fits': fits, 'count': count, 'lossPct': round(losses[count], 3),
        'tried': [{'count': c, 'lossPct': round(v, 3)} for c, v in sorted(losses.items()) if v is not None],
    }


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
