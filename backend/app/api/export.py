from datetime import date

from flask import Blueprint, send_file

from app.api import inputs
from app.services.financial_workbook import AMOUNTS, SYMBOL, build

bp = Blueprint('export', __name__)

BIG = 1e15
TERMS = {
    'losses': (0, 100), 'ageing': (0, 100), 'uncertainty': (0, 100), 'level': (50, 90), 'price': (0, 1000), 'priceRise': (-50, 50), 'fund': (0, 1000),
    'fx': (0.01, 1e4), 'inflation': (-50, 50), 'discount': (0, 100), 'life': (1, 50), 'tax': (0, 100), 'holiday': (0, 50), 'writeOff': (1, 50),
    'loan': (0, 100), 'loanRate': (0, 100), 'loanYears': (1, 50),
}
WHOLE = ('level', 'life', 'holiday', 'writeOff', 'loanYears')
YEAR = ('mwh', 'revenue', 'opex', 'writeOff', 'tax', 'project', 'projectSum', 'interest', 'repaid', 'ownerTax', 'owner', 'ownerSum')


def _part(body, key, kind=dict):
    part = body.get(key)
    if not isinstance(part, kind):
        raise inputs.BadInput(f'Missing {key}.')
    return part


def _numbers(source, keys, optional=()):
    if not isinstance(source, dict):
        raise inputs.BadInput('A number is missing.')
    return {k: None if k in optional and source.get(k) is None else inputs.number(source, k, k, -BIG, BIG) for k in keys}


def _lines(body, key):
    lines = _part(body, key, list)
    if not 1 <= len(lines) <= 40:
        raise inputs.BadInput(f'Missing {key}.')
    out = []
    for line in lines:
        numbers = _numbers(line, ('quantity', 'unitCost'))
        if not isinstance(line.get('by'), str) or line['by'] not in AMOUNTS:
            raise inputs.BadInput('Unknown cost unit.')
        out.append({'id': line.get('id'), 'label': str(line.get('label', ''))[:80], 'by': line['by'], **numbers})
    return out


def read(body):
    currency = body.get('currency')
    if not isinstance(currency, str) or currency not in SYMBOL:
        raise inputs.BadInput('Choose dollars or baht.')
    terms = _part(body, 'terms')
    terms = {k: inputs.number(terms, k, k, *limits) for k, limits in TERMS.items()}
    terms.update({k: int(terms[k]) for k in WHOLE})
    if terms['level'] not in (50, 75, 90):
        raise inputs.BadInput('Unknown energy estimate.')
    design = _part(body, 'design')
    years = _part(body, 'years', list)
    if len(years) != terms['life']:
        raise inputs.BadInput('The years do not match the lifetime.')
    return {
        'currency': currency,
        'terms': terms,
        'site': dict(zip(('lat', 'lon'), inputs.site({k: body.get(k) for k in ('lat', 'lon')})[:2])),
        'design': {
            'label': str(design.get('label', ''))[:80], 'count': inputs.number(design, 'count', 'Turbines', 1, 1000), 'mw': inputs.number(design, 'mw', 'MW', 0.001, 1e5),
            'site': str(design.get('site', ''))[:80],
            **_numbers(design, ('aepGwh', 'wakeLossPct', 'landKm2', 'roadKm', 'cableKm', 'circuits', 'gridKm', 'exports', 'depthM'), ('depthM',)),
        },
        'capex': _lines(body, 'capex'),
        'opex': _lines(body, 'opex'),
        'returns': _numbers(
            _part(body, 'returns'), ('firstGwh', 'borrowed', 'equity', 'irrBeforeTax', 'irr', 'ownerIrr', 'npv', 'lcoe', 'payback', 'ownerPayback', 'minCover'),
            ('irrBeforeTax', 'irr', 'ownerIrr', 'lcoe', 'payback', 'ownerPayback', 'minCover')),
        'years': [{'year': i + 1, **_numbers(y, (*YEAR, 'cover'), ('cover',))} for i, y in enumerate(years)],
    }


@bp.route('/export/financial', methods=['POST'])
def financial():
    book = build(read(inputs.json_body()))
    return send_file(
        book, as_attachment=True, download_name=f'wind_farm_finances_{date.today().isoformat()}.xlsx',
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
