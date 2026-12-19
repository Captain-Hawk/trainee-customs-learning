---
id: valuation-classification-and-origin-method-03
title: "Learn the method: how an HS code is built and how to read a tariff line"
group: valuation-classification-and-origin
method_guide: true
sections:
  - "Harmonized System (HS 2022) code structure"
  - "MRA Integrated Tariff as at 1 October 2026"
law_checked: 2026-10-01
status: verified
sources:
  - title: "MRA Customs Tariff Schedules (Integrated Tariff) as at 01 October 2026, HS 2022 version"
    url: "https://mra.mu/download/TariffInf011026.pdf"
  - title: "MRA complex classification case: stuffed toy animal with blanket"
    url: "https://mra.mu/download/StuffedToyAnimalBlanket.pdf"
---

{% floorCase %}
- **Situation:** A declarant shows you the code 9503.00.30 on a bill of entry for a stuffed toy owl.
- **Key facts:** A colleague says the first four digits are enough because every country uses the same code.
- **Key facts:** You need to explain what each part of the code means, and which part is Mauritius's own, before you check the line in the MRA Integrated Tariff.
---answer---
- **Applying the law:** The first two digits (95) are the chapter, the first four (95.03) are the heading and the first six (9503.00) are the subheading, which come from the Harmonized System, HS 2022 version (MRA Integrated Tariff, 1 October 2026).
- **Legal outcome:** The last two digits (30) are the Mauritius national line (Harmonized System (HS 2022) code structure).
- **Legal outcome:** MRA classified a stuffed toy owl under 9503.00.30 in its published case (MRA case, stuffed toy animal with blanket).
- **Calculation:** Four digits are not enough, because the duty rates sit on the full 8-digit line (Harmonized System (HS 2022) code structure).
{% endfloorCase %}

{% streetRule %}
- **Core principle:** Read an HS code from left to right: chapter, heading, subheading, then the Mauritius line (Harmonized System (HS 2022) code structure).
- **Core principle:** The first six digits are the international HS; the last two are Mauritius's own (Harmonized System (HS 2022) code structure).
{% endstreetRule %}

{% why %}
- **International basis:** The Harmonized System gives every trading country the same first six digits for the same goods.
- **Statutory aim:** Mauritius's Integrated Tariff uses the HS 2022 version and adds its own digits to set its rates.
{% endwhy %}

### An HS code, piece by piece

{% visual "How an HS code is built" %}
<svg class="alc-visual__svg" viewBox="0 0 580 96" role="img" aria-label="How an HS code is built" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="5" width="132" height="46" fill="#1d70b8"/><text x="76.0" y="36" text-anchor="middle" font-size="22" font-weight="700" fill="#ffffff">95</text><text x="76.0" y="70" text-anchor="middle" font-size="13" fill="#0b0c0c">Chapter</text><text x="76.0" y="87" text-anchor="middle" font-size="13" fill="#0b0c0c">2 digits</text><rect x="150" y="5" width="132" height="46" fill="#1d70b8"/><text x="216.0" y="36" text-anchor="middle" font-size="22" font-weight="700" fill="#ffffff">95.03</text><text x="216.0" y="70" text-anchor="middle" font-size="13" fill="#0b0c0c">Heading</text><text x="216.0" y="87" text-anchor="middle" font-size="13" fill="#0b0c0c">4 digits</text><rect x="290" y="5" width="132" height="46" fill="#1d70b8"/><text x="356.0" y="36" text-anchor="middle" font-size="22" font-weight="700" fill="#ffffff">9503.00</text><text x="356.0" y="70" text-anchor="middle" font-size="13" fill="#0b0c0c">Subheading</text><text x="356.0" y="87" text-anchor="middle" font-size="13" fill="#0b0c0c">6 digits</text><rect x="430" y="5" width="132" height="46" fill="#1d70b8"/><text x="496.0" y="36" text-anchor="middle" font-size="22" font-weight="700" fill="#ffffff">9503.00.30</text><text x="496.0" y="70" text-anchor="middle" font-size="13" fill="#0b0c0c">Mauritius line</text><text x="496.0" y="87" text-anchor="middle" font-size="13" fill="#0b0c0c">8 digits</text></svg>
{% endvisual %}

| Part | Digits | Example | Who sets it |
|---|---|---|---|
| Chapter | 2 | 95 | Harmonized System |
| Heading | 4 | 95.03 | Harmonized System |
| Subheading | 6 | 9503.00 | Harmonized System |
| National line | 8 | 9503.00.30 | Mauritius (MRA Integrated Tariff) |

Chapters are grouped into Sections. The titles of Sections and Chapters only help you find your way; they do not decide the classification (GIR 1, see the next unit).

### Reading one tariff line

The MRA Integrated Tariff of 1 October 2026 has these columns: Heading, H.S. Code, Description, Statistical Unit, General, Excise Duty, VAT, and one column for each trade agreement (COMESA, SADC, IOC, India, Pakistan, EC, Türkiye, UK, China, AfCFTA, UAE).

How to read it:
1. Find the heading (4 digits), then go down to your 8-digit H.S. Code.
2. In the Description column, dashes show the level: a line with more dashes sits under the line above it with fewer dashes.
3. The General column is the customs duty rate when no agreement rate is claimed.
4. An agreement column applies only if the goods meet that agreement's rules of origin and you have the proof it asks for (see the origin unit).
5. Read the Excise Duty and VAT columns on the same line.

You can:
- Use the first six digits to compare the same goods with any country that uses the HS.
- Use the 8-digit Mauritius line to find the rates in the MRA Integrated Tariff.

You cannot:
- Cannot classify by the title of a Section or Chapter alone (GIR 1).
- Cannot use an agreement column without meeting that agreement's origin rules.

{% flowchart %}
flowchart LR
  A["Chapter: 2 digits"] --> B["Heading: 4 digits"]
  B --> C["Subheading: 6 digits"]
  C --> D["Mauritius line: 8 digits"]
  D --> E["Read General, Excise Duty, VAT and agreement columns"]
{% endflowchart %}

{% limits %}
- **Boundary:** The international HS stops at six digits; the last two digits are set in the MRA Integrated Tariff.
- **Boundary:** An agreement rate applies only when the goods meet that agreement's rules of origin.
{% endlimits %}

{% recall %}
Q: In the code 6301.40.00, which digits are the heading?
A: 63.01, the first four digits (HS 2022, MRA Integrated Tariff of 1 October 2026).
---
Q: Which digits of an 8-digit Mauritius code come from the international Harmonized System?
A: The first six digits. The last two are the Mauritius national line in the MRA Integrated Tariff.
---
Q: When does the General column rate apply?
A: When no agreement rate is claimed for the goods. An agreement column applies only if the goods meet that agreement's rules of origin.
{% endrecall %}
