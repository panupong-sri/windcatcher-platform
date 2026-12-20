"""Financial workbook with live formulas.

Repeats the yearly steps of lib/finance/cashflow.ts, so a changed input in
Excel moves the returns. The page's own results are stored in the formula
cells, because phone previews don't calculate. All money is in the currency
the page shows.
"""
from io import BytesIO

import xlsxwriter

FONT = 'Arial'
SYMBOL = {'USD': '$', 'THB': '฿'}
# What a cost line grows with: its unit, and the inputs that are multiplied.
AMOUNTS = {
    'turbine': ('turbine', ('turbines',)), 'MW': ('MW', ('mw',)), 'roads': ('km', ('roads',)), 'cables': ('km', ('cables',)),
    'grid': ('km', ('grid',)), 'export': ('km', ('grid', 'exports')), 'land': ('km²', ('land',)),
}
FIRST = 5  # Excel row of year 0 in the cash flow sheet


def build(data):
    out = BytesIO()
    book = xlsxwriter.Workbook(out, {'in_memory': True, 'strings_to_formulas': False, 'strings_to_urls': False, 'strings_to_numbers': False})
    Writer(book, data).write()
    book.close()
    out.seek(0)
    return out


class Writer:
    def __init__(self, book, data):
        self.book, self.data = book, data
        self.symbol = SYMBOL[data['currency']]
        self.at = {}  # input name -> cell reference
        self.formats = {}

    def format(self, number='General', **style):
        key = (number, *sorted(style.items()))
        if key not in self.formats:
            self.formats[key] = self.book.add_format({'font_name': FONT, 'font_size': 10, 'num_format': number, **style})
        return self.formats[key]

    def input_format(self, number='General'):
        return self.format(number, bg_color='#FFF6D6', font_color='#1E5690', border=1, border_color='#E3CE8B')

    @property
    def head(self):
        return self.format(bold=True, bg_color='#0E6E66', font_color='#FFFFFF', text_wrap=True, valign='vcenter')

    def sheet(self, name, title, note, widths):
        ws = self.book.add_worksheet(name)
        ws.hide_gridlines(2)
        for col, width in enumerate(widths):
            ws.set_column(col, col, width)
        ws.write(0, 0, title, self.format(bold=True, font_size=14))
        ws.write(1, 0, note, self.format(font_color='#566375'))
        ws.set_landscape()
        ws.fit_to_pages(1, 0)
        return ws

    def write(self):
        # The order here is the order of the tabs.
        summary = self.sheet('Summary', 'Wind farm finances', 'Calculated by the other sheets. Change the yellow cells there.', [44, 20, 62])
        self.inputs(self.sheet('Inputs', 'Inputs', 'Change the yellow cells. Every sheet follows.', [46, 18, 16, 64]))
        for key, title, unit in (('capex', 'CAPEX', ''), ('opex', 'OPEX', ' a year')):
            self.costs(key, title, unit)
        self.flow()
        self.summary(summary)

    def inputs(self, ws):
        d, t = self.data['design'], self.data['terms']
        dollars = self.data['currency'] == 'USD'
        level = f"P{t['level']}"
        sea = d['depthM'] is not None
        rows = [
            ('Design', None),
            ('turbines', 'Turbines', d['count'], '', '0', d['label']),
            ('mw', 'Farm size', d['mw'], 'MW', '0.0', ''),
            ('site', 'Kind of site', d['site'], '', '@', 'Export again from the page for another kind'),
            *([('depth', 'Water depth', d['depthM'], 'm', '0', 'Already in the cost of foundations. Export again for another depth')] if sea else
              [('roads', 'Roads', d['roadKm'], 'km', '0.0', 'Shortest network between the turbines, plus 7 rotor diameters to the road outside')]),
            ('cables', 'Cables between turbines', d['cableKm'], 'km', '0.0', f"{d['circuits']:.0f} circuits back to the substation, in straight lines"),
            ('grid', 'Distance from the substation to shore' if d['exports'] else 'Line from the substation to the grid', d['gridKm'], 'km', '0.0', ''),
            *([('exports', 'Export cables side by side', d['exports'], '', '0', 'One for every 300 MW')] if d['exports'] else []),
            ('land', 'Sea area' if sea else 'Land', d['landKm2'], 'km²', '0.00', 'Outline of the farm with its setback'),
            ('aep', 'Energy a year after wakes', d['aepGwh'], 'GWh', '0.00', f"PyWake simulation. Wakes take {d['wakeLossPct']:.1f}%"),
            ('Energy sold', None),
            ('losses', 'Other losses', t['losses'] / 100, '', '0.0%', 'Downtime, cables and other losses after wakes'),
            ('uncertainty', 'Uncertainty of yearly energy', t['uncertainty'] / 100, '', '0.0%', 'One standard deviation'),
            ('level', 'Energy estimate', level, '', '@', 'P50 is the middle estimate. P90 is reached with a 90% chance'),
            ('ageing', 'Energy lost to ageing', t['ageing'] / 100, 'a year', '0.00%', ''),
            ('Price', None),
            ('price', 'Price of power in year 1', t['price'], '฿/kWh', '0.0000', 'Thai feed-in tariff for wind, 2022–2030, unless changed'),
            ('priceRise', 'Rise of the price', t['priceRise'] / 100, 'a year', '0.0%', ''),
            ('fund', 'Power Development Fund', t['fund'], '฿/kWh', '0.0000', 'Paid out of the price'),
            ('fx', 'Exchange rate' if dollars else 'Baht per unit of this workbook', t['fx'] if dollars else 1, '฿ per $' if dollars else '', '0.00',
             'Turns the price into dollars' if dollars else f"Keep at 1. Costs were turned into baht at {t['fx']:g} ฿ per $"),
            ('inflation', 'Rise of the running cost', t['inflation'] / 100, 'a year', '0.0%', ''),
            ('discount', 'Return wanted (discount rate)', t['discount'] / 100, 'a year', '0.0%', 'With inflation'),
            ('Tax', None),
            ('tax', 'Company tax', t['tax'] / 100, '', '0.0%', ''),
            ('holiday', 'Years without tax', t['holiday'], 'years', '0', 'BOI promotion; check the current notice'),
            ('writeOff', 'Years to write off the build cost', t['writeOff'], 'years', '0', 'Equal parts each year'),
            ('Loan', None),
            ('loan', 'Share borrowed', t['loan'] / 100, '', '0%', ''),
            ('loanRate', 'Loan interest', t['loanRate'] / 100, 'a year', '0.0%', ''),
            ('loanYears', 'Loan length', min(t['loanYears'], t['life']), 'years', '0', 'Up to the lifetime. Equal payments each year'),
            ('Fixed in this file', None),
            ('life', 'Lifetime', t['life'], 'years', '0', 'Export again from the page for another lifetime'),
        ]
        fixed = {'life', 'site', 'depth'} if dollars else {'life', 'site', 'depth', 'fx'}
        r = 3
        for row in rows:
            if row[1] is None:
                ws.merge_range(r, 0, r, 3, row[0], self.head)
            else:
                key, label, value, unit, number, note = row
                ws.write(r, 0, label, self.format())
                ws.write(r, 1, value, self.format(number) if key in fixed else self.input_format(number))
                ws.write(r, 2, unit, self.format(font_color='#566375'))
                ws.write(r, 3, note, self.format(font_color='#566375'))
                self.at[key] = f'Inputs!$B${r + 1}'
                if key == 'level':
                    ws.data_validation(r, 1, r, 1, {'validate': 'list', 'source': ['P50', 'P75', 'P90']})
            r += 1
        ws.freeze_panes(3, 0)

    def costs(self, key, title, per):
        ws = self.sheet(title, title, f'All money in {self.symbol}{per}. Change the yellow cells.', [40, 12, 10, 20, 22, 12])
        for col, text in enumerate(('Item', 'Amount', 'Unit', f'Cost per unit ({self.symbol})', f'Total ({self.symbol})', 'Share')):
            ws.write(3, col, text, self.head)
        lines = self.data[key]
        last = 4 + len(lines)
        total = sum(line['quantity'] * line['unitCost'] for line in lines)
        for i, line in enumerate(lines):
            r = 4 + i
            cost = line['quantity'] * line['unitCost']
            ws.write(r, 0, line['label'], self.format())
            unit, factors = AMOUNTS[line['by']]
            ws.write_formula(r, 1, '=' + '*'.join(self.at[f] for f in factors), self.format('#,##0.00'), line['quantity'])
            ws.write(r, 2, unit, self.format())
            ws.write(r, 3, line['unitCost'], self.input_format('#,##0'))
            ws.write_formula(r, 4, f'=B{r + 1}*D{r + 1}', self.format('#,##0'), cost)
            ws.write_formula(r, 5, f'=IF($E${last + 1}=0,0,E{r + 1}/$E${last + 1})', self.format('0.0%'), cost / total if total else 0)
        bold = {'bold': True, 'top': 1}
        ws.write(last, 0, 'Total', self.format(**bold))
        for col in (1, 2, 3):
            ws.write_blank(last, col, None, self.format(**bold))
        ws.write_formula(last, 4, f'=SUM(E5:E{last})', self.format('#,##0', **bold), total)
        ws.write_formula(last, 5, f'=SUM(F5:F{last})', self.format('0.0%', **bold), 1 if total else 0)
        ws.write(last + 1, 0, 'Per kW', self.format())
        ws.write_formula(last + 1, 4, f"=E{last + 1}/({self.at['mw']}*1000)", self.format('#,##0'), total / (self.data['design']['mw'] * 1000))
        ws.freeze_panes(4, 0)
        self.at[key] = f'{title}!$E${last + 1}'
        self.at[f'{key}PerKw'] = f'{title}!$E${last + 2}'

    def flow(self):
        a = self.at
        columns = [
            'Year', 'Energy sold (MWh)', 'Income', 'Running cost', 'Cash before tax', 'Write-off', 'Losses carried forward', 'Tax', 'Project cash after tax', 'Running sum',
            'Loan still owed', 'Interest', 'Loan repaid', 'Losses carried forward, with loan', 'Tax, with loan', "Owners' cash", "Owners' running sum", 'Loan cover (DSCR)',
        ]
        ws = self.sheet('Cash flow', 'Cash flow by year', f'All money in {self.symbol} of each year. Everything here is a formula.', [7] + [15] * 17)
        ws.set_row(3, 45)
        for col, text in enumerate(columns):
            ws.write(3, col, text, self.head)
        whole, ratio = self.format('#,##0;[Red]-#,##0'), self.format('0.00')
        r0 = self.data['returns']
        zero = {
            'E': (f"=-{a['capex']}", -(r0['borrowed'] + r0['equity'])), 'G': ('=0', 0), 'I': (f'=E{FIRST}', -(r0['borrowed'] + r0['equity'])),
            'J': (f'=I{FIRST}', -(r0['borrowed'] + r0['equity'])), 'K': (f"={a['capex']}*{a['loan']}", r0['borrowed']), 'N': ('=0', 0),
            'P': (f'=E{FIRST}+K{FIRST}', -r0['equity']), 'Q': (f'=P{FIRST}', -r0['equity']),
        }
        ws.write(FIRST - 1, 0, 0, self.format('0'))
        for col, (formula, value) in zero.items():
            ws.write_formula(f'{col}{FIRST}', formula, whole, value)
        below = f'IF({a["level"]}="P90",1.2816,IF({a["level"]}="P75",0.6745,0))'
        loan_years = f"MIN({a['loanYears']},{a['life']})"
        owed = r0['borrowed']
        loss = owner_loss = 0
        for y in self.data['years']:
            n, r = y['year'], FIRST + y['year']
            p = r - 1
            owed = max(0, owed - y['repaid'])
            profit = y['revenue'] - y['opex'] - y['writeOff']
            loss = max(0, loss - profit)
            owner_loss = max(0, owner_loss - (profit - y['interest']))
            paying = f'A{r}<={loan_years}'
            first = f"MAX(0,{a['aep']}*1000*(1-{a['losses']})*(1-{below}*{a['uncertainty']}))" if n == 1 else f"B{p}*(1-{a['ageing']})"
            ws.write(r - 1, 0, n, self.format('0'))
            for col, formula, value, number in (
                ('B', first, y['mwh'], whole),
                ('C', f"B{r}*1000*({a['price']}*(1+{a['priceRise']})^(A{r}-1)-{a['fund']})/{a['fx']}", y['revenue'], whole),
                ('D', f"{a['opex']}*(1+{a['inflation']})^(A{r}-1)", y['opex'], whole),
                ('E', f'C{r}-D{r}', y['revenue'] - y['opex'], whole),
                ('F', f"IF(A{r}<={a['writeOff']},{a['capex']}/{a['writeOff']},0)", y['writeOff'], whole),
                ('G', f'MAX(0,G{p}-(E{r}-F{r}))', loss, whole),
                ('H', f"IF(A{r}<={a['holiday']},0,{a['tax']}*MAX(0,E{r}-F{r}-G{p}))", y['tax'], whole),
                ('I', f'E{r}-H{r}', y['project'], whole),
                ('J', f'J{p}+I{r}', y['projectSum'], whole),
                ('K', f'MAX(0,K{p}-M{r})', owed, whole),
                ('L', f"K{p}*{a['loanRate']}", y['interest'], whole),
                ('M', f"IF({paying},IF({a['loanRate']}=0,K${FIRST}/{loan_years},K${FIRST}*{a['loanRate']}/(1-(1+{a['loanRate']})^-{loan_years}))-L{r},0)", y['repaid'], whole),
                ('N', f'MAX(0,N{p}-(E{r}-F{r}-L{r}))', owner_loss, whole),
                ('O', f"IF(A{r}<={a['holiday']},0,{a['tax']}*MAX(0,E{r}-F{r}-L{r}-N{p}))", y['ownerTax'], whole),
                ('P', f'E{r}-O{r}-L{r}-M{r}', y['owner'], whole),
                ('Q', f'Q{p}+P{r}', y['ownerSum'], whole),
                ('R', f'IF(AND({paying},L{r}+M{r}>0),(E{r}-O{r})/(L{r}+M{r}),"")', '' if y['cover'] is None else y['cover'], ratio),
            ):
                ws.write_formula(f'{col}{r}', f'={formula}', number, value)
        ws.freeze_panes(4, 1)
        self.last = FIRST + len(self.data['years'])

    def summary(self, ws):
        a, d, r0 = self.at, self.data['design'], self.data['returns']
        capex = r0['borrowed'] + r0['equity']

        def cells(col, start=FIRST):
            return f"'Cash flow'!{col}{start}:{col}{self.last}"

        def back(flow, total):
            """Years until the running sum passes zero for good."""
            sums = cells(total)
            late = f"SUMPRODUCT(MAX(({sums}<0)*{cells('A')}))"  # last year still in debt
            return (f"=IF('Cash flow'!{total}{self.last}<0,\"not within the lifetime\",IF(MIN({sums})>=0,0,"
                    f'{late}-INDEX({sums},{late}+1)/INDEX({cells(flow)},{late}+2)))')

        rate = a['discount']
        kwh = f"NPV({rate},{cells('B', FIRST + 1)})*1000"
        s = self.symbol
        none = 'never'
        big, share, price = f'"{s}"#,##0', '0.0%', f'"{s}"0.0000'
        rows = [
            ('Project', None),
            ('Turbine', d['label'], None, '@', ''),
            ('Farm size (MW)', f"={a['mw']}", d['mw'], '0.0', ''),
            ('Energy sold in year 1 (GWh)', f"='Cash flow'!B{FIRST + 1}/1000", r0['firstGwh'], '0.0', 'After all losses, at the chosen estimate'),
            ('Build cost (CAPEX)', f"={a['capex']}", capex, big, ''),
            ('Build cost per kW', f"={a['capexPerKw']}", capex / (d['mw'] * 1000), big, ''),
            ('Running cost (OPEX) a year', f"={a['opex']}", sum(line['quantity'] * line['unitCost'] for line in self.data['opex']), big, "In today's money"),
            ('Returns', None),
            ('Project IRR before tax', f"=IFERROR(IRR({cells('E')}),\"{none}\")", r0['irrBeforeTax'], share, 'Yearly return on the whole build cost'),
            ('Project IRR after tax', f"=IFERROR(IRR({cells('I')}),\"{none}\")", r0['irr'], share, 'Compare with the return wanted'),
            ("Owners' IRR (equity)", f"=IFERROR(IRR({cells('P')}),\"{none}\")", r0['ownerIrr'], share, 'On the money the owners put in, after loan and tax'),
            ('Net present value (NPV)', f"=I{FIRST}+NPV({rate},{cells('I', FIRST + 1)})".replace('=I', "='Cash flow'!I", 1), r0['npv'], big, 'After tax. Above zero means the project earns more than the return wanted'),
            ('Cost per kWh (LCOE)', f"=({a['capex']}+NPV({rate},{cells('D', FIRST + 1)}))/({kwh})", r0['lcoe'], price, 'Flat price that covers all costs before tax'),
            ('Payback of the project (years)', back('I', 'J'), r0['payback'], '0.0', ''),
            ("Payback of the owners' money (years)", back('P', 'Q'), r0['ownerPayback'], '0.0', ''),
            ('Lowest loan cover (DSCR)', f"=IF(COUNT({cells('R', FIRST + 1)})=0,\"no loan\",MIN({cells('R', FIRST + 1)}))", r0['minCover'], '0.00', 'Cash over loan payment in the tightest year'),
        ]
        missing = {'Payback of the project (years)': 'not within the lifetime', "Payback of the owners' money (years)": 'not within the lifetime', 'Lowest loan cover (DSCR)': 'no loan'}
        r = 3
        for label, formula, *rest in rows:
            if formula is None:
                ws.merge_range(r, 0, r, 2, label, self.head)
            else:
                value, number, note = rest
                style = self.format(number, bold=True, align='right')
                ws.write(r, 0, label, self.format())
                if label != 'Turbine':
                    ws.write_formula(r, 1, formula, style, missing.get(label, none) if value is None else value)
                else:
                    ws.write_string(r, 1, formula, style)
                ws.write(r, 2, note, self.format(font_color='#566375'))
            r += 1
        site = self.data.get('site')
        sea = d['depthM'] is not None
        notes = [
            f"Site: {site['lat']:.4f}, {site['lon']:.4f}" if site else None,
            f"An early estimate, not a quote or financial advice. Costs are world averages for farms {'at sea' if sea else 'on land'}, split by a US study.",
            f"Left out: {'' if sea else 'taking the farm down at the end, '}carbon credits, months, and the 5-year limit on using past tax losses.",
        ]
        for note in filter(None, notes):
            r += 1
            ws.write(r, 0, note, self.format(font_color='#566375'))
