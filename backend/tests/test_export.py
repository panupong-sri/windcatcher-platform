"""The workbook's formulas must give the page's numbers."""
import copy
import io
import json
from pathlib import Path

import formulas
import openpyxl
import pytest

from app import create_app

CASES = json.loads((Path(__file__).parent / 'financial_cases.json').read_text())
RESULTS = {
    'Project IRR before tax': 'irrBeforeTax', 'Project IRR after tax': 'irr', "Owners' IRR (equity)": 'ownerIrr', 'Net present value (NPV)': 'npv',
    'Cost per kWh (LCOE)': 'lcoe', 'Payback of the project (years)': 'payback', "Payback of the owners' money (years)": 'ownerPayback',
    'Lowest loan cover (DSCR)': 'minCover', 'Energy sold in year 1 (GWh)': 'firstGwh',
}


@pytest.fixture
def client():
    return create_app('development').test_client()


def workbook(client, case):
    res = client.post('/export/financial', json=case)
    assert res.status_code == 200, res.get_json()
    return res.data


def recalculate(data, path, changes=None):
    """The summary after working out every formula again, by label."""
    book = openpyxl.load_workbook(io.BytesIO(data))
    for label, value in (changes or {}).items():
        next(row[1] for row in book['Inputs'].iter_rows() if row[0].value == label).value = value
    book.save(path)
    cells = formulas.ExcelModel().loads(str(path)).finish().calculate()
    values = {k.upper(): v.ranges and v.value[0, 0] for k, v in cells.items() if hasattr(v, 'ranges')}
    name = path.name.upper()
    return {row[0].value: values.get(f"'[{name}]SUMMARY'!B{row[0].row}") for row in book['Summary'].iter_rows(min_row=4) if row[0].value}


@pytest.mark.parametrize('name', CASES)
def test_formulas_match_the_page(client, tmp_path, name):
    case = CASES[name]
    summary = recalculate(workbook(client, case), tmp_path / 'book.xlsx')
    for label, key in RESULTS.items():
        want, got = case['returns'][key], summary[label]
        if want is None:
            assert isinstance(str(got), str) and not str(got).replace('.', '').isdigit(), label
        else:
            assert float(got) == pytest.approx(want, rel=1e-5), label


def test_a_changed_input_moves_the_returns(client, tmp_path):
    """The 'usual' case with P90 energy chosen in Excel is the 'baht' case, whose rates of return don't depend on the currency."""
    summary = recalculate(workbook(client, CASES['usual']), tmp_path / 'book.xlsx', {'Energy estimate': 'P90'})
    for label in ('Project IRR before tax', 'Project IRR after tax', "Owners' IRR (equity)", 'Lowest loan cover (DSCR)'):
        assert float(summary[label]) == pytest.approx(CASES['baht']['returns'][RESULTS[label]], rel=1e-5), label


def test_stored_values_show_without_calculating(client):
    book = openpyxl.load_workbook(io.BytesIO(workbook(client, CASES['usual'])), data_only=True)
    assert book.sheetnames == ['Summary', 'Inputs', 'CAPEX', 'OPEX', 'Cash flow']
    shown = {row[0].value: row[1].value for row in book['Summary'].iter_rows(min_row=4)}
    assert shown['Project IRR after tax'] == pytest.approx(CASES['usual']['returns']['irr'])
    # A turbine name is text, even one that looks like a formula.
    assert shown['Turbine'] == '=Test 3 MW'


@pytest.mark.parametrize('break_it', [
    lambda c: c.pop('terms'), lambda c: c.pop('years'), lambda c: c['years'].pop(), lambda c: c.update(currency='EUR'), lambda c: c.update(currency=[]),
    lambda c: c['terms'].update(life='x'), lambda c: c['terms'].update(level=60), lambda c: c['capex'][0].update(by='box'), lambda c: c['capex'][0].update(by=[]),
    lambda c: c.update(capex=[]), lambda c: c['years'].__setitem__(0, None), lambda c: c['design'].update(mw=0), lambda c: c['returns'].update(npv=None),
    lambda c: c['capex'].__setitem__(0, 3),
])
def test_bad_requests(client, break_it):
    case = copy.deepcopy(CASES['usual'])
    break_it(case)
    res = client.post('/export/financial', json=case)
    assert res.status_code == 400 and res.get_json()['error']


def test_a_farther_shore_costs_more(client, tmp_path):
    """The cable to shore is the distance times the number of cables."""
    case = CASES['sea']
    data = workbook(client, case)
    kilometres = case['design']['gridKm'] + 10
    summary = recalculate(data, tmp_path / 'book.xlsx', {'Distance from the substation to shore': kilometres})
    export = next(line for line in case['capex'] if line['by'] == 'export')
    before = sum(line['quantity'] * line['unitCost'] for line in case['capex'])
    assert case['design']['exports'] == 2
    assert float(summary['Build cost (CAPEX)']) == pytest.approx(before + 20 * export['unitCost'], rel=1e-9)
