---
id: valuation-classification-and-origin-method-05
title: "Learn the method: when two headings fit (GIR 2 and GIR 3)"
group: valuation-classification-and-origin
method_guide: true
sections:
  - "General Interpretative Rules 2 and 3 (HS 2022)"
law_checked: 2026-10-01
status: verified
sources:
  - title: "MRA Customs Tariff Schedules (Integrated Tariff) as at 01 October 2026, HS 2022 version, General Rules for the Interpretation of the Harmonized System"
    url: "https://mra.mu/download/TariffInf011026.pdf"
  - title: "MRA complex classification case: stuffed toy animal with blanket (WCO doc ref L 10513)"
    url: "https://mra.mu/download/StuffedToyAnimalBlanket.pdf"
---

{% floorCase %}
- **Situation:** A shop imports a stuffed toy owl, 33 cm high, packed for retail sale together with a 100% polyester blanket of 130 x 180 cm.
- **Importer view:** The importer declares both under the toy heading 95.03 as one set.
- **Officer view:** Another officer says the blanket should decide, because it costs more.
- **Question:** How do you classify the two items?
---answer---
- **Answer 1:** First check whether they form a set put up for retail sale under GIR 3(b).
- **Answer 2:** MRA's published case tested three conditions: the items are different articles in different headings (met), and they are put together to meet a particular need or carry out a specific activity (not met).
- **Answer 2, third condition:** They are packed for sale to users without repacking (met) (General Interpretative Rules 2 and 3 (HS 2022)).
- **Answer 3:** Because the second condition fails, there is no set, so each item is classified on its own (GIR 3(b)).
- **Answer 3, result:** The blanket goes under 6301.40.00 and the toy under 9503.00.30, using GIR 1, GIR 3(b) and GIR 6 (MRA case, stuffed toy animal with blanket).
{% endfloorCase %}

{% streetRule %}
- **Specificity first:** If two headings fit, try the most specific under GIR 3(a) first (General Interpretative Rules 2 and 3 (HS 2022)).
- **Character and order:** If GIR 3(a) fails, use essential character (3(b)), then the last heading in numerical order (3(c)) (General Interpretative Rules 2 and 3 (HS 2022)).
{% endstreetRule %}

{% why %}
- **GIR 3:** Applies when goods are prima facie classifiable under two or more headings, giving a fixed order of tests so one heading is chosen.
{% endwhy %}

{% official "MRA Integrated Tariff (HS 2022), General Rules for the Interpretation of the Harmonized System", "Rule 2", "mra-tariff" %}
(a) Any reference in a heading to an article shall be taken to include a reference to that article incomplete or unfinished, provided that, as presented, the incomplete or unfinished article has the essential character of the complete or finished article. It shall also be taken to include a reference to that article complete or finished (or falling to be classified as complete or finished by virtue of this Rule), presented unassembled or disassembled.
(b) Any reference in a heading to a material or substance shall be taken to include a reference to mixtures or combinations of that material or substance with other materials or substances. Any reference to goods of a given material or substance shall be taken to include a reference to goods consisting wholly or partly of such material or substance. The classification of goods consisting of more than one material or substance shall be according to the principles of Rule 3.
{% endofficial %}

{% official "MRA Integrated Tariff (HS 2022), General Rules for the Interpretation of the Harmonized System", "Rule 3", "mra-tariff" %}
When by application of Rule 2 (b) or for any other reason, goods are, prima facie, classifiable under two or more headings, classification shall be effected as follows:
(a) The heading which provides the most specific description shall be preferred to headings providing a more general description. However, when two or more headings each refer to part only of the materials or substances contained in mixed or composite goods or to part only of the items in a set put up for retail sale, those headings are to be regarded as equally specific in relation to those goods, even if one of them gives a more complete or precise description of the goods.
(b) Mixtures, composite goods consisting of different materials or made up of different components, and goods put up in sets for retail sale, which cannot be classified by reference to 3 (a), shall be classified as if they consisted of the material or component which gives them their essential character, insofar as this criterion is applicable.
(c) When goods cannot be classified by reference to 3 (a) or 3 (b), they shall be classified under the heading which occurs last in numerical order among those which equally merit consideration.
{% endofficial %}

### GIR 2 in plain words

| Rule | Plain words | Illustration (labelled for teaching) |
|---|---|---|
| 2(a) incomplete | An unfinished article counts as the finished one if, as presented, it already has the essential character of the finished article | A bicycle without its saddle is still a bicycle (heading 87.12) |
| 2(a) unassembled | A complete article arriving taken apart counts as the assembled article | A bicycle in a box, in pieces, is still a bicycle (heading 87.12) |
| 2(b) mixtures | A heading that names a material also covers mixtures and goods made wholly or partly of it | |

When 2(b) makes two headings fit, go to GIR 3.

### GIR 3 in plain words: three tests, in order

| Test | Ask | If yes |
|---|---|---|
| 3(a) Most specific | Does one heading describe the goods more exactly than the others? | Use that heading (but see the exception below) |
| 3(b) Essential character | Which material or component gives the mixture, composite goods or set its essential character? | Classify as if the goods were made only of that |
| 3(c) Last in number | Still no answer? | Use the heading that comes last in numerical order among those that equally merit consideration |

Exception for 3(a): if each heading covers only part of mixed or composite goods, or part of a set, treat them as equally specific and go to 3(b).

Illustration for 3(a) (labelled for teaching): carpets made to fit a car could look like car accessories (heading 87.08) or like carpets (heading 57.03). Heading 57.03 names carpets exactly, so it is the more specific heading.

### Is it a set? Three conditions (MRA case)

1. At least two different articles that would fall in different headings.
2. Put up together to meet a particular need or carry out a specific activity.
3. Put up for sale directly to users without repacking.

All three must be met. In the toy and blanket case, condition 2 failed, so each item was classified on its own.

You can:
- Treat an incomplete or unassembled article as the complete article when, as presented, it has the essential character of the complete article (GIR 2(a)).
- Classify a set put up for retail sale by the component that gives it its essential character, when 3(a) cannot decide (GIR 3(b)).
- Choose the heading last in numerical order when 3(a) and 3(b) cannot decide (GIR 3(c)).

You cannot:
- Cannot jump to GIR 3(c) before trying GIR 3(a) and then GIR 3(b).
- Cannot treat items as a set unless all three conditions are met (MRA case, stuffed toy animal with blanket).

{% flowchart %}
flowchart TD
  A["Goods fit two or more headings"] --> B{"One heading most specific? (GIR 3(a))"}
  B -->|Yes| Z["Use it"]
  B -->|No| C{"Essential character found? (GIR 3(b))"}
  C -->|Yes| Z
  C -->|No| D["Heading last in numerical order (GIR 3(c))"]
{% endflowchart %}

{% limits %}
- **Boundary:** GIR 3 is used only when goods are, at first sight, classifiable under two or more headings.
- **Boundary:** The three tests in GIR 3 are used in order: 3(a), then 3(b), then 3(c).
- **Boundary:** When headings each cover only part of mixed or composite goods or of a set, they count as equally specific under 3(a).
{% endlimits %}

{% recall %}
Q: A complete article arrives taken apart in one box. Which rule lets you classify it as the assembled article?
A: GIR 2(a), which covers an article presented unassembled or disassembled.
---
Q: In what order do you apply the three tests of GIR 3?
A: 3(a) most specific description, then 3(b) essential character, then 3(c) heading last in numerical order.
---
Q: Why were the toy owl and the blanket not classified as one set?
A: They were not put up together to meet a particular need or carry out a specific activity, so they were classified separately under 9503.00.30 and 6301.40.00 (MRA case, stuffed toy animal with blanket).
{% endrecall %}
