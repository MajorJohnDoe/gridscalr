# Product glossary

Canonical English and Swedish terms for the interface, reports and help. Use
these terms consistently when adding catalog keys. The English term is the
stable identifier in the project file; only the displayed text is translated.

| English | Swedish | Notes |
| --- | --- | --- |
| takeoff | mängdning | The act of measuring drawings to produce procurement quantities. |
| Takeoff workspace | Mängdningsarbetsyta | The full-window takeoff mode with **Schedules**, **Order**, **Spaces** and **Definitions** (Mängdscheman, Beställning, Utrymmen, Definitioner); opened by **View → Takeoff workspace** (`Ctrl+Alt+W`). |
| Definitions | Definitioner | The workspace area for **Objects**, **Fields** and **Key figures** (Objekt, Fält, Nyckeltal); there is no separate Schema tab. |
| takeoff table | mängdschema | A saved definition of columns, filters, grouping, sorting and totals that can be placed on a drawing. |
| card | kort | One of the four built-in (or custom) key figures shown in the Takeoff dock; a card counts only what its sources feed it. |
| card source | kortkälla | The category or count type a Walls or Doors card reads. |
| order | beställning | The procurement view with waste, rounding and export in the workspace **Order** view (**View → Order…** or `Ctrl+Alt+Q`). |
| markup | markering | Any measurement, drawing or symbol placed on a drawing. |
| layer | lager | A measurement or drawing layer. Layers are never mixed. |
| quantity | mängd | A calculated length, area, volume, count, angle or slope. |
| count | antal / räkna | **Antal** is the noun and quantity type; **räkna** is the tool/action. |
| count type | antalstyp | A door, window, fixture or custom counted object. |
| built-in count type | inbyggd antalstyp | Named by the interface language; cannot be renamed or deleted. |
| count schedule | antalstabell | The quantity row per count type, not a door/window schedule. |
| pieces per object | delar per objekt | Multi-piece count objects such as a double door. |
| waste | spill | The percentage added for cutting and breakage. |
| order quantity | beställningsmängd | Net quantity after waste and rounding. |
| reference view | referensvy | The read-only same-page or revision pane. |
| scale | skala | Drawing scale such as 1:100 or a calibrated points-per-metre value. |
| calibration | kalibrering | Measuring a known dimension to derive the scale. |
| page scale lock | sidans skallås | Prevents a page scale from changing accidentally. |
| properties | egenskaper | The right-hand inspector for the active layer and selection. |
| project settings | projektinställningar | Settings stored in the `.gridscalr` file. |
| preferences | inställningar | App-level settings stored on this computer. |
| deduction area | avdragsarea | An area subtracted from a gross measurement. |
| revision cloud | revideringsmoln | A cloud markup around a changed area. |
| drawing export | ritningsexport | The flattened PDF export of drawings and markups. |
| quantity report | mängdrapport | The A4 PDF report and its CSV/XLSX equivalents. |
| report metadata | rapportmetadata | Facility, client, project number, revision, author, date and notes. |
| facility | fastighet | The property or facility named on a report. |
| client | kund | The organisation receiving the report. |
| report logo | rapportlogotyp | Optional image embedded in the project and shown on the report. |
| custom field | anpassat fält | A project-defined typed value on a measurement or a space. |
| space | utrymme | A building, floor, room or zone in the space register. |
| space register | utrymmesregister | The space tree in the workspace **Spaces** view (**View → Spaces…**, `Utrymmen…`). |
| Row basis | Radens underlag | The workspace inspector's derived explanation of a selected row: included sources, exclusions and totals. |
| Basis | Underlag | The readiness strip in **Schedules** that counts missing spaces, areas, room names and page scales with links to where they can be fixed. |
| measured area | mätt area | A space area derived from its linked area measurements; never stored. |
| manual area | manuell area | The explicit `areaM2`, used only while no measurement is linked. |

## Rules

- Do not translate stable project values such as category names, room names,
  symbol ids, layer names or file paths.
- Keep the English word as the search synonym when a Swedish label replaces it.
- When a term changes, update this glossary together with the catalog, the user
  guide and the report headings.
