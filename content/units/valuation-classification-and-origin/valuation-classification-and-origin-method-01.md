---
id: valuation-classification-and-origin-method-01
title: "Learn the method: which valuation method applies, and Method 1 step by step"
group: valuation-classification-and-origin
method_guide: true
sections:
  - "Customs Act s.18"
  - "Customs Act s.18A"
  - "Customs Regulations reg.10"
  - "Customs Regulations reg.10A"
  - "Customs Regulations reg.10G"
law_checked: 2026-10-01
status: verified
sources:
  - title: "Customs Act (MRA copy dated 1 October 2026)"
    url: "sources/pdf/CustomsAct1988.pdf"
  - title: "Customs Regulations (MRA copy dated 1 October 2026)"
    url: "sources/pdf/CustomsRegulations1989.pdf"
  - title: "WTO Agreement on Implementation of Article VII of GATT 1994 (Customs Valuation Agreement)"
    url: "https://www.wto.org/english/docs_e/legal_e/downloads_e/CVA_en.pdf"
---

{% floorCase %}
- **Situation:** A trader imports 500 pairs of shoes from an unrelated supplier abroad.
- **Amounts involved:** The invoice price is Rs 100,000.
- **Amounts involved:** The trader also paid Rs 3,000 commission to the seller's sales agent, Rs 2,000 commission to the trader's own buying agent, and Rs 1,000 for cartons not included in the price.
- **More amounts:** The trader paid Rs 8,000 freight to Port Louis, Rs 1,000 insurance, and Rs 5,000 royalty for the trademark on the shoes.
- **Key facts:** The figures are made up for practice.
- **Question:** What is the customs value?
---answer---
- **Answer 1:** Method 1 (transaction value) applies, because the sale is between unrelated persons and every addition can be worked out (s.18(1), reg.10A(2), reg.10A(4)).
- **Answer 2:** Start from the price paid, Rs 100,000, and add the selling commission Rs 3,000 (reg.10A(1)(a)(i)), the cartons Rs 1,000 (reg.10A(1)(a)(i)), and the freight Rs 8,000 (reg.10A(1)(a)(iv)).
- **Answer 2, further additions:** Add the insurance Rs 1,000 (reg.10A(1)(a)(i)) and the royalty Rs 5,000 (reg.10A(1)(a)(iii)).
- **Answer 3:** Do not add the buying commission, because reg.10A(1)(a)(i) excludes buying commissions.
- **Answer 4:** Customs value: Rs 118,000 (reg.10).
{% endfloorCase %}

{% streetRule %}
- **Method 1 first:** Always try transaction value first: the price paid or payable, plus listed costs, minus allowed post-import deductions (s.18A, reg.10A).
- **Valuation ladder:** Move down the valuation ladder one step at a time only when Method 1 cannot be used (s.18).
{% endstreetRule %}

{% why %}
- **reg.10(1):** Questions on section 18 may be interpreted in accordance with the WTO Agreement and its publications.
- **WTO preamble:** The Agreement's preamble states the need for a fair, uniform and neutral system for valuing goods that rules out arbitrary or fictitious customs values.
{% endwhy %}

{% law "Customs Regulations", "reg.10", "customs-regulations.txt" %}
10. Determination of Value.
(1) Where a question of interpretation arises in relation to the application of the provisions
of section 18 of the Act and any regulations made under the Act, it shall be lawful for
the matter to be interpreted in accordance with the Agreement and any relevant
publications of the World Trade Organisation relating to it.
(2) the Agreement and the publications referred to in paragraph (1) shall be available from
the Comptroller for consultation.
{% endlaw %}

{% official "WTO Customs Valuation Agreement", "Annex I, Note to Article 1, paragraph 1", "wto-cva" %}
The price actually paid or payable is the total payment made or to be made by the buyer to or for the benefit of the seller for the imported goods.
{% endofficial %}

### "Price actually paid or payable", made very clear

This phrase is the heart of Method 1 (s.18A). The Regulations let you read it with the WTO Agreement (reg.10(1)), and the Agreement's note above explains it.

| Word | Plain meaning | Source |
|---|---|---|
| Paid | Money the buyer has already given for the goods | Note to Article 1, para 1: "made" |
| Payable | Money the buyer still owes for the goods, for example a balance due later | Note to Article 1, para 1: "to be made" |
| Total | Every payment for the goods counts, not only the invoice line | Note to Article 1, para 1 |
| To or for the benefit of the seller | Paid to the seller, or paid to someone else so that the seller gains | Note to Article 1, para 1 |
| Directly or indirectly | Indirect example: the buyer pays off a debt the seller owes | Note to Article 1, para 1 |

What is out, under the same note (Annex I, Note to Article 1, paras 2 to 4):
- Activities the buyer does on their own account, such as their own advertising, unless Article 8 or reg.10A(1)(a) lists them.
- Post-import construction, assembly, maintenance or technical help, transport after importation, and Mauritius duties and taxes, if shown separately from the price.
- Payments from buyer to seller that are not for the imported goods, such as dividends.

**Worked example (made-up figures)**
- The invoice is Rs 100,000. The buyer paid a Rs 40,000 deposit and owes Rs 60,000 on delivery.
- The buyer also paid Rs 10,000 that the seller owed to a third party, as part of the deal for these goods.
- Price actually paid or payable: 40,000 paid + 60,000 payable + 10,000 indirect = Rs 110,000.
- The buyer's own Rs 5,000 radio advertising in Mauritius is not added.

### The valuation ladder: which method applies

{% visual "The valuation ladder" %}
<svg class="alc-visual__svg" viewBox="0 0 640 274" role="img" aria-label="The valuation ladder, from Method 1 at the top to Method 6 at the bottom" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="5" width="620" height="38" fill="#1d70b8" stroke="#1d70b8"/><text x="24" y="30" font-size="16" font-weight="700" fill="#ffffff">1. Transaction value</text><text x="616" y="30" text-anchor="end" font-size="14" fill="#ffffff">s.18A</text><rect x="50" y="49" width="580" height="38" fill="#e8f1f8" stroke="#1d70b8"/><text x="64" y="74" font-size="16" font-weight="700" fill="#0b0c0c">2. Identical goods</text><text x="616" y="74" text-anchor="end" font-size="14" fill="#0b0c0c">s.18B</text><rect x="90" y="93" width="540" height="38" fill="#e8f1f8" stroke="#1d70b8"/><text x="104" y="118" font-size="16" font-weight="700" fill="#0b0c0c">3. Similar goods</text><text x="616" y="118" text-anchor="end" font-size="14" fill="#0b0c0c">s.18C</text><rect x="130" y="137" width="500" height="38" fill="#e8f1f8" stroke="#1d70b8"/><text x="144" y="162" font-size="16" font-weight="700" fill="#0b0c0c">4. Deductive</text><text x="616" y="162" text-anchor="end" font-size="14" fill="#0b0c0c">s.18D</text><rect x="170" y="181" width="460" height="38" fill="#e8f1f8" stroke="#1d70b8"/><text x="184" y="206" font-size="16" font-weight="700" fill="#0b0c0c">5. Computed</text><text x="616" y="206" text-anchor="end" font-size="14" fill="#0b0c0c">s.18E</text><rect x="210" y="225" width="420" height="38" fill="#e8f1f8" stroke="#1d70b8"/><text x="224" y="250" font-size="16" font-weight="700" fill="#0b0c0c">6. Fall back</text><text x="616" y="250" text-anchor="end" font-size="14" fill="#0b0c0c">s.18F</text></svg>
{% endvisual %}

Think of six steps on a ladder. You start at the top and only step down when the step you are on cannot be used (s.18(2), s.18(4)).

| Step | Method | Use it when | Law |
|---|---|---|---|
| 1 | Transaction value | There is a sale for export to Mauritius, at arm's length, with no condition that affects the value, and you can work out every addition | s.18A, reg.10A |
| 2 | Identical goods | Method 1 fails, and the same goods from the same producer and country were exported to Mauritius at or about the same time | s.18B, reg.10B |
| 3 | Similar goods | Method 2 fails, and goods that closely resemble these and do the same job were exported to Mauritius at or about the same time | s.18C, reg.10C |
| 4 | Deductive | Method 3 fails. Start from the selling price in Mauritius and take costs off | s.18D, reg.10D |
| 5 | Computed | Method 4 fails. Build the value up from the producer's costs plus usual profit | s.18E, reg.10E |
| 6 | Fall back | Every method above fails. Use methods 1 to 5 again, applied in a reasonable manner | s.18F |

Only one change to the order is allowed: the importer may ask in writing to use Method 5 before Method 4 (s.18(3)).

### Method 1 step by step

1. Find the price paid or payable for the goods sold for export to Mauritius (s.18A).
2. Check the three conditions. If any condition fails, go to Method 2.
   - The sale is at arm's length, as if between persons who are not related (reg.10A(2)(a)).
   - The price is not subject to some other condition or consideration that affects the value (reg.10A(2)(b)).
   - You have enough information to work out every addition (reg.10A(4)).
3. Add what is not already in the price (reg.10A(1)(a)):
   - Commissions except buying commissions, brokerage, packing, insurance and charges paid by the importer.
   - Goods or services the importer supplied free or cheaply for producing the goods.
   - Royalties and licence fees for patents, trademarks and copyrights.
   - Transport to Mauritius with loading, unloading and handling.
4. Take out what the law allows, if shown separately from the price (reg.10A(1)(b)): building, putting up, assembling, maintaining or giving technical help with goods such as plant or machinery after they arrive.
5. Leave out interest on a written financing deal, if the four conditions in reg.10G are met.
6. The result is the customs value.

### Worked example (made-up figures)

| Item | Rs | Add or not | Law |
|---|---|---|---|
| Invoice price | 100,000 | Start here | s.18A |
| Seller's agent commission | 3,000 | Add | reg.10A(1)(a)(i) |
| Buyer's own buying commission | 2,000 | Do not add | reg.10A(1)(a)(i) |
| Cartons not in the price | 1,000 | Add | reg.10A(1)(a)(i) |
| Freight to Port Louis | 8,000 | Add | reg.10A(1)(a)(iv) |
| Insurance | 1,000 | Add | reg.10A(1)(a)(i) |
| Trademark royalty | 5,000 | Add | reg.10A(1)(a)(iii) |
| Customs value | 118,000 | | |

### Easy way to remember Method 1

Price paid + costs to get the goods made and brought here - costs after arrival = customs value.

You can:
- Use the transaction value when the three conditions in reg.10A(2) and reg.10A(4) are met (s.18A).
- Add each amount listed in reg.10A(1)(a), to the extent it is not already in the price.
- Take out post-import assembly, maintenance or technical help shown separately from the price (reg.10A(1)(b)).

You cannot:
- Cannot add a buying commission (reg.10A(1)(a)(i)).
- Cannot add the buyer's own activities on their own account, such as their own advertising, unless reg.10A(1)(a) lists them (WTO Agreement, Annex I, Note to Article 1, para 2).
- Cannot use Method 1 when you lack the information to work out an addition (reg.10A(4)).
- Cannot skip down the ladder while Method 1 can still be used (s.18(2)).

{% flowchart %}
flowchart TD
  A["Sale for export to Mauritius? (s.18A)"] -->|Yes| B["Arm's length, no condition, all additions known? (reg.10A(2), reg.10A(4))"]
  A -->|No| M2["Go to Method 2: identical goods (s.18B)"]
  B -->|Yes| C["Price paid + reg.10A(1)(a) additions - reg.10A(1)(b) deductions"]
  B -->|No| M2
  C --> D["Customs value"]
{% endflowchart %}

{% limits %}
- **Boundary:** Method 1 can be used only if all three conditions in reg.10A(2) and reg.10A(4) are met.
- **Boundary:** The only change allowed to the ladder's order is Method 5 before Method 4, on the importer's written notice (s.18(3)).
- **Boundary:** Interest is left out only when every condition in reg.10G(a) to (d) is met.
{% endlimits %}

{% recall %}
Q: The buyer has paid a deposit and still owes the balance. What is the price actually paid or payable?
A: Both together: the deposit is "paid" and the balance is "payable", because the price is the total payment made or to be made by the buyer to or for the benefit of the seller (WTO Agreement, Annex I, Note to Article 1, para 1; reg.10(1)).
---
Q: Name the three conditions that must be met before Method 1 can be used.
A: The sale is at arm's length as if between unrelated persons (reg.10A(2)(a)), the price is not subject to a condition or consideration affecting value (reg.10A(2)(b)), and there is enough information to work out every addition (reg.10A(4)).
---
Q: Which is the only change allowed to the order of the valuation methods?
A: The importer may ask in writing for Method 5 (computed) to be used before Method 4 (deductive) (s.18(3)).
{% endrecall %}
