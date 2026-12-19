---
id: valuation-classification-and-origin-method-06
title: "Learn the method: the last rules, GIR 4 and GIR 5 (most akin, cases and packing)"
group: valuation-classification-and-origin
method_guide: true
sections:
  - "General Interpretative Rules 4 and 5 (HS 2022)"
law_checked: 2026-10-01
status: verified
sources:
  - title: "MRA Customs Tariff Schedules (Integrated Tariff) as at 01 October 2026, HS 2022 version, General Rules for the Interpretation of the Harmonized System"
    url: "https://mra.mu/download/TariffInf011026.pdf"
---

{% floorCase %}
- **Situation:** A musician imports a guitar together with a hard case shaped to fit it, sold with the guitar.
- **Key facts:** In the same shipment, a trader imports shoes in ordinary cardboard boxes, and a gas supplier imports gas in steel cylinders that are sent back and refilled many times.
- **Question:** Do the case, the boxes and the cylinders take their own headings, or go with the goods?
---answer---
- **Applying the law:** The guitar case is specially shaped to contain a specific article, suitable for long-term use, presented with the guitar and of a kind normally sold with it, so it is classified with the guitar (GIR 5(a)).
- **Legal outcome:** The cardboard boxes are packing of a kind normally used for shoes, so they go with the shoes (GIR 5(b)).
- **Legal outcome:** GIR 5(b) is not binding for the cylinders if they are clearly suitable for repetitive use (GIR 5(b)).
{% endfloorCase %}

{% streetRule %}
- **Core principle:** A fitted case sold with its article goes with the article (General Interpretative Rules 4 and 5 (HS 2022)).
- **Core principle:** Ordinary packing goes with the goods, unless it is clearly made to be used again and again (General Interpretative Rules 4 and 5 (HS 2022)).
- **Core principle:** GIR 4 is the last resort, for goods no other rule can place (General Interpretative Rules 4 and 5 (HS 2022)).
{% endstreetRule %}

{% why %}
- **Statutory aim:** GIR 5 settles how containers and packing presented with goods are classified.
- **Statutory aim:** GIR 4 gives a heading to goods that cannot be classified under Rules 1 to 3.
{% endwhy %}

{% official "MRA Integrated Tariff (HS 2022), General Rules for the Interpretation of the Harmonized System", "Rule 4", "mra-tariff" %}
Goods which cannot be classified in accordance with the above Rules shall be classified under the heading appropriate to the goods to which they are most akin.
{% endofficial %}

{% official "MRA Integrated Tariff (HS 2022), General Rules for the Interpretation of the Harmonized System", "Rule 5", "mra-tariff" %}
In addition to the foregoing provisions, the following Rules shall apply in respect of the goods referred to therein:
(a) Camera cases, musical instrument cases, gun cases, drawing instrument cases, necklace cases and similar containers, specially shaped or fitted to contain a specific article or set of articles, suitable for long-term use and presented with the articles for which they are intended, shall be classified with such articles when of a kind normally sold therewith. This Rule does not, however, apply to containers which give the whole its essential character;
(b) Subject to the provisions of Rule 5 (a) above, packing materials and packing containers presented with the goods therein shall be classified with the goods if they are of a kind normally used for packing such goods. However, this provision is not binding when such packing materials or packing containers are clearly suitable for repetitive use.
{% endofficial %}

### GIR 5 in plain words

| Rule | Goes with the goods when | Does not go with the goods when |
|---|---|---|
| 5(a) Cases | Specially shaped or fitted for a specific article, suitable for long-term use, presented with the article, and of a kind normally sold with it (for example camera, musical instrument, gun, drawing instrument and necklace cases) | The container gives the whole its essential character |
| 5(b) Packing | Packing materials and containers of a kind normally used for packing such goods, presented with them | The packing is clearly suitable for repetitive use |

### GIR 4 in plain words

If goods cannot be classified by Rules 1 to 3, classify them under the heading for the goods they are most akin to. Use it only after Rules 1, 2 and 3 have all failed.

### The full order, on one card

| Order | Rule | Question |
|---|---|---|
| 1 | GIR 1 | What do the heading words and the Notes say? |
| 2 | GIR 2 | Is it incomplete, unassembled, or a mixture? |
| 3 | GIR 3 | Two headings fit: most specific, essential character, last in number? |
| 4 | GIR 4 | Nothing fits: which goods is it most akin to? |
| 5 | GIR 5 | Is there a case or packing presented with it? |
| 6 | GIR 6 | Which subheading, at the same level? |

You can:
- Classify a fitted case with its article when every condition in GIR 5(a) is met.
- Classify normal packing with the goods (GIR 5(b)).
- Use GIR 4 when the goods cannot be classified under Rules 1 to 3.

You cannot:
- Cannot apply GIR 5(a) to a container that gives the whole its essential character.
- Cannot treat GIR 5(b) as binding for packing clearly suitable for repetitive use.

{% flowchart %}
flowchart TD
  A["Container or packing presented with goods"] --> B{"Fitted case for a specific article, long-term use, normally sold with it? (GIR 5(a))"}
  B -->|Yes| C{"Does the case give the whole its essential character?"}
  C -->|No| D["Classify with the article"]
  C -->|Yes| E["GIR 5(a) does not apply"]
  B -->|No| F{"Normal packing for such goods? (GIR 5(b))"}
  F -->|Yes| G{"Clearly suitable for repetitive use?"}
  G -->|No| D
  G -->|Yes| H["GIR 5(b) not binding"]
{% endflowchart %}

{% limits %}
- **Boundary:** GIR 5(a) does not apply to containers that give the whole its essential character.
- **Boundary:** GIR 5(b) is subject to GIR 5(a), and is not binding for packing clearly suitable for repetitive use.
- **Boundary:** GIR 4 is used only for goods that cannot be classified under Rules 1 to 3.
{% endlimits %}

{% recall %}
Q: A camera is imported with its fitted leather case, normally sold with it. How is the case classified?
A: With the camera, because GIR 5(a) covers camera cases specially shaped or fitted, suitable for long-term use, presented with the article and of a kind normally sold with it.
---
Q: When is GIR 5(b) not binding for packing?
A: When the packing materials or containers are clearly suitable for repetitive use (GIR 5(b)).
---
Q: When may GIR 4 be used?
A: Only when the goods cannot be classified under Rules 1 to 3; they then go under the heading for the goods to which they are most akin (GIR 4).
{% endrecall %}
