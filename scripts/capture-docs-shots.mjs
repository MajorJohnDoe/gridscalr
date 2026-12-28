/**
 * Screenshot title, alt text and description for the manifest and the docs.
 *
 * Each shot carries its English metadata at the top level and the Swedish
 * metadata under `sv`, so a locale capture never falls back to copying the
 * English strings into another locale's manifest entries (#494).
 * `shotsForLocale` is the only way capture code reads the catalogue: it
 * returns flat `{ file, title, alt, description }` entries for the locale.
 */
export const shots = [
  {
    file: "hero.png",
    title: "Measurement takeoff",
    alt: "GridScalr showing a calibrated industrial floor plan with the Warehouse floor area selected and its Properties panel with category, room, area mode, fields and field set.",
    description:
      "A calibrated industrial takeoff with rectangle areas, counts, a deduction and drawing annotations; the selected Warehouse floor area's category, room, area mode, Fields section and field set are shown in Properties.",
    sv: {
      title: "Mätning och mängdning",
      alt: "GridScalr med en kalibrerad industriritning över en planlösning med golvytan Warehouse floor markerad och panelen Egenskaper med kategori, rum, arealäge, fält och fältuppsättning.",
      description:
        "En kalibrerad industrimängdning med rektangulära areor, antal objekt, ett avdrag och anteckningar på ritningen; den markerade golvytan Warehouse floor visar kategori, rum, arealäge, fältavsnittet och fältuppsättningen i Egenskaper.",
    },
  },
  {
    file: "theme-steel.png",
    title: "Default (steel) theme",
    alt: "GridScalr with the steel interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "The default flat mid-grey theme with a steel-blue accent.",
    sv: {
      title: "Standardtema (stål)",
      alt: "GridScalr med gränssnittstemat stål, en kalibrerad industriritning över planlösningen och panelen Egenskaper.",
      description: "Det platta standardtemat i mellangrått med en blå accent i stål.",
    },
  },
  {
    file: "theme-medium-grey.png",
    title: "Medium Gray theme",
    alt: "GridScalr with the medium gray interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "The neutral mid-gray theme with the jade accent.",
    sv: {
      title: "Mellangrått tema",
      alt: "GridScalr med det mellangråa gränssnittstemat, en kalibrerad industriritning över planlösningen och panelen Egenskaper.",
      description: "Det neutrala mellangråa temat med accent i jade.",
    },
  },
  {
    file: "theme-light-green.png",
    title: "Light theme",
    alt: "GridScalr with the light interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "A cool light theme with white panels for bright rooms.",
    sv: {
      title: "Ljust tema",
      alt: "GridScalr med det ljusa gränssnittstemat, en kalibrerad industriritning över planlösningen och panelen Egenskaper.",
      description: "Ett svalt ljust tema med vita paneler för ljusa rum.",
    },
  },
  {
    file: "theme-light-grey.png",
    title: "Light Gray theme",
    alt: "GridScalr with the light gray interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "A neutral grey light theme with white inputs and a blue accent.",
    sv: {
      title: "Ljusgrått tema",
      alt: "GridScalr med det ljusgråa gränssnittstemat, en kalibrerad industriritning över planlösningen och panelen Egenskaper.",
      description: "Ett neutralt ljusgrått tema med vita inmatningsfält och en blå accent.",
    },
  },
  {
    file: "theme-dark-grey.png",
    title: "Dark Gray theme",
    alt: "GridScalr with the dark gray interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "Low-chroma dark chrome with the jade accent.",
    sv: {
      title: "Mörkgrått tema",
      alt: "GridScalr med det mörkgråa gränssnittstemat, en kalibrerad industriritning över planlösningen och panelen Egenskaper.",
      description: "Mörkt gränssnitt med låg färgmättnad och accent i jade.",
    },
  },
  {
    file: "theme-navy.png",
    title: "Navy theme",
    alt: "GridScalr with the navy interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "Blue-shifted dark chrome with the jade accent.",
    sv: {
      title: "Marinblått tema",
      alt: "GridScalr med det marinblå gränssnittstemat, en kalibrerad industriritning över planlösningen och panelen Egenskaper.",
      description: "Marinblått mörkt gränssnitt med accent i jade.",
    },
  },
  {
    file: "theme-slate.png",
    title: "Slate theme",
    alt: "GridScalr with the slate interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "Blue-grey chrome with white text and a muted steel accent.",
    sv: {
      title: "Skiffertema",
      alt: "GridScalr med skiffertemat för gränssnittet, en kalibrerad industriritning över planlösningen och panelen Egenskaper.",
      description: "Skiffergrått gränssnitt med vit text och en dämpad accent i stål.",
    },
  },
  {
    file: "measure.png",
    title: "Measure and annotate",
    alt: "GridScalr with the Length tool active, the Layers panel open and a compact New measurement summary in the context bar, with Properties on the right.",
    description: "Measurement and drawing tools share one canvas but stay on separate layer types.",
    sv: {
      title: "Mät och annotera",
      alt: "GridScalr med verktyget Längd aktivt, panelen Lager öppen och en kompakt sammanfattning av Ny mätning i kontextraden, med Egenskaper till höger.",
      description: "Mät- och ritverktyg delar samma arbetsyta men ligger på separata lagertyper.",
    },
  },
  {
    file: "measure-flyout.png",
    title: "Measurement flyout",
    alt: "The GridScalr measurement flyout with category, room, area shape, area mode and target layer beside the active Area tool.",
    description: "One flyout owns the New measurement settings and the page-scoped target layer.",
    sv: {
      title: "Alternativ för ny mätning",
      alt: "Panelen Alternativ för ny mätning i GridScalr med kategori, rum, areaform, arealäge och mållager bredvid det aktiva Areaverktyget.",
      description:
        "En panel samlar inställningarna för Ny mätning och mållagret för den aktuella sidan.",
    },
  },
  {
    file: "calibration.png",
    title: "Calibration",
    alt: "The GridScalr Calibrate page 1 dialog with a 10 m known length in metres, the option to apply the scale to all pages and the option to update measurements already created on the affected pages, over the calibrated plan.",
    description:
      "Calibrate a page against a known dimension or enter a printed scale, then lock it against accidental changes.",
    sv: {
      title: "Kalibrering",
      alt: "Dialogen Kalibrera sida 1 i GridScalr med en känd längd på 10 m i meter, alternativet att tillämpa skalan på alla sidor och alternativet att uppdatera mätningar som redan skapats på de berörda sidorna, ovanpå den kalibrerade planen.",
      description:
        "Kalibrera en sida mot en känd längd eller ange en tryckt skala och lås den sedan mot oavsiktliga ändringar.",
    },
  },
  {
    file: "markups.png",
    title: "Markups and layers",
    alt: "GridScalr Layers panel with a revision cloud around a loading dock, a callout at the entrance and an inspected stamp.",
    description: "Revision clouds, callouts and status stamps live on drawing layers.",
    sv: {
      title: "Markeringar och lager",
      alt: "Panelen Lager i GridScalr med ett revideringsmoln runt en lastkaj, ett anrop vid entrén och en inspekterad stämpel.",
      description: "Revideringsmoln, anrop och statusstämplar ligger på ritlager.",
    },
  },
  {
    file: "layers.png",
    title: "Expanded layer items",
    alt: "GridScalr Layers panel with page-scoped layers, a measurement layer expanded to show items on the current page, and the Add/Deduct switch in the context bar.",
    description:
      "Expand a layer to inspect every item, select it on the plan and choose additive or deduction areas.",
    sv: {
      title: "Lagerobjekt i utökat läge",
      alt: "Panelen Lager i GridScalr med sidavgränsade lager, ett mätlager utökat för att visa objekten på den aktuella sidan och omkopplaren Lägg till/Dra av i kontextraden.",
      description:
        "Utöka ett lager för att inspektera varje objekt, markera det på ritningen och välja areor som läggs till eller dras av.",
    },
  },
  {
    file: "layers-light-green.png",
    title: "Layers in the light theme",
    alt: "GridScalr Layers panel in the Light Green theme with the drawing layer section, the expanded measurement layer section and its footer actions on a light inset surface.",
    description:
      "Layer sections follow every palette; the light theme uses its own inset instead of a dark surface.",
    sv: {
      title: "Lager i det ljusa temat",
      alt: "Panelen Lager i GridScalr i det ljusa temat med ritlagersektionen, den utökade mätlagersektionen och dess sidfotsåtgärder på en ljus infälld yta.",
      description:
        "Lagersektioner följer varje palett; det ljusa temat använder en egen infälld yta i stället för en mörk yta.",
    },
  },
  {
    file: "operation-card.png",
    title: "Operation card sheet",
    alt: "GridScalr showing an A3 operation card sheet with schematic symbols for heat exchanger, fans, valves and dampers, the drawing layers and the sheet title block.",
    description:
      "Draw operation cards with the schematic symbol library, sheet templates and page-scoped layers.",
    sv: {
      title: "Driftkortsblad",
      alt: "GridScalr med ett A3-driftkortsblad med schematiska symboler för värmeväxlare, fläktar, ventiler och spjäll, ritlagren och bladets titelblock.",
      description:
        "Rita driftkort med symbolbiblioteket för scheman, bladmallar och sidavgränsade lager.",
    },
  },
  {
    file: "quantities.png",
    title: "Order",
    alt: "The GridScalr Takeoff workspace Order view with the filter rail, a live summary table of gross, deduction, net, waste and order quantities by category and room, and the Order details inspector.",
    description:
      "Order is the procurement view of the unified Takeoff workspace: it applies waste and rounding to the visible takeoff and never stores a second copy of the numbers.",
    sv: {
      title: "Beställning",
      alt: "Vyn Beställning i GridScalrs mängdningsarbetsyta med filterpanelen, en levande sammanfattningstabell över brutto, avdrag, netto, spill och beställningsmängder per kategori och rum samt detaljinspektören Beställning.",
      description:
        "Beställning är upphandlingsvyn i den enhetliga mängdningsarbetsytan: den tillämpar spill och avrundning på den synliga mängdningen och lagrar aldrig en andra kopia av talen.",
    },
  },
  {
    file: "takeoff-settings-objects.png",
    title: "Takeoff workspace — Definitions: Objects",
    alt: "The GridScalr Takeoff workspace Definitions Objects section with the canonical six-column table of measured categories and counted types, the defaults strip for default category, waste, rounding and units, the custom Socket count type with its glyph picker, and the object definition inspector.",
    description:
      "Measured and counted objects share one six-column table, with inline add/edit rows and editable waste, rounding and default-category settings; each counted object chooses the vector glyph used on the plan and in exports.",
    sv: {
      title: "Mängdningsarbetsyta – Definitioner: Objekt",
      alt: "Avsnittet Objekt i Definitioner i GridScalrs mängdningsarbetsyta med den kanoniska sexkolumntabellen över mätta kategorier och räknade typer, standardraden för standardkategori, spill, avrundning och enheter, den anpassade antalstypen Socket med sin symbolväljare samt inspektören för objektdefinitionen.",
      description:
        "Mätta och räknade objekt delar en sexkolumntabell med infogade tilläggs- och redigeringsrader och redigerbara inställningar för standardkategori, spill och avrundning; varje räknat objekt väljer den vektorsymbol som används på ritningen och i exporten.",
    },
  },
  {
    file: "count-schedule.png",
    title: "Count schedule",
    alt: "The GridScalr Markups table with the Count type column visible and the Count schedule grouping, showing count rows grouped by count type and room.",
    description:
      "Use the Count type column, the count-type filter and the Count schedule grouping to review counted objects by type and room.",
    sv: {
      title: "Antalstabell",
      alt: "Markeringstabellen i GridScalr med kolumnen Antalstyp synlig och grupperingen Antalstabell, som visar räknade rader grupperade efter antalstyp och rum.",
      description:
        "Använd kolumnen Antalstyp, filtret för antalstyp och grupperingen Antalstabell för att granska räknade objekt per typ och rum.",
    },
  },
  {
    file: "markups-list.png",
    title: "Markups list",
    alt: "The GridScalr Markups panel with a saved Room review view, building, floor and room groups, and the Name, Type, Page, Layer, Value, Category and Room columns.",
    description:
      "A docked, project-wide list with saved views, configurable columns, grouping, filters, and row navigation.",
    sv: {
      title: "Markeringslista",
      alt: "Panelen Markeringslista i GridScalr med en sparad vy med namnet Room review, grupper för byggnad, våningsplan och rum samt kolumnerna Namn, Typ, Sida, Lager, Värde, Kategori och Rum.",
      description:
        "En dockad projektövergripande lista med sparade vyer, konfigurerbara kolumner, gruppering, filter och navigering mellan rader.",
    },
  },
  {
    file: "symbols.png",
    title: "Symbol library",
    alt: "The GridScalr symbol library opened from the tool rail, with searchable fire, evacuation, HVAC, electrical, building and waste symbols, the fire extinguisher symbol armed for placement, and the Markups list grouped by symbol category with a status column.",
    description:
      "Place vector facility symbols with category colours, rotation and inspection status, then review them in the Markups list.",
    sv: {
      title: "Symbolbibliotek",
      alt: "Symbolbiblioteket i GridScalr öppnat från verktygslisten, med sökbara symboler för brand, utrymning, ventilation, el, byggnad och avfall, brandsläckaren vald för placering och Markeringar grupperade efter symbolkategori med statuskolumn.",
      description:
        "Placera vektorsymboler för anläggningar med kategorifärger, rotation och besiktningsstatus och granska dem sedan i Markeringslistan.",
    },
  },
  {
    file: "images.png",
    title: "Embedded images",
    alt: "The GridScalr plan with an embedded inspection photo of a loading dock selected, showing image handles and the Properties panel with image mode and opacity controls.",
    description:
      "Embed PNG or JPEG photos in a project, place them above the PDF or below markups, and adjust size, rotation and opacity.",
    sv: {
      title: "Inbäddade bilder",
      alt: "Ritningen i GridScalr med ett inbäddat inspektionsfoto av en lastkaj markerat, med bildhandtag och panelen Egenskaper med kontroller för bildläge och opacitet.",
      description:
        "Bädda in PNG- eller JPEG-foton i ett projekt, placera dem över PDF:en eller under markeringarna och justera storlek, rotation och opacitet.",
    },
  },
  {
    file: "export.png",
    title: "Drawing export",
    alt: "The GridScalr Drawing PDF export dialog with page range, crop area, layer selection, labels and legend options.",
    description:
      "Export visible markups as a flattened drawing PDF without modifying the source drawing.",
    sv: {
      title: "Exportera ritning som PDF",
      alt: "Dialogen Exportera ritning som PDF i GridScalr med sidintervall, exportområde, lagerval, etiketter och alternativ för teckenförklaring.",
      description:
        "Exportera synliga markeringar som en utplattad ritnings-PDF utan att ändra källritningen.",
    },
  },
  {
    file: "package.png",
    title: "Project package",
    alt: "The GridScalr Package project dialog with optional quantity exports, drawing PDF and original TIF scans switched off, and a note that packages require the desktop app in the browser fallback.",
    description:
      "Package the project and its drawings as a standard ZIP with a manifest and checksums; reports and original scans stay opt-in.",
    sv: {
      title: "Paketera projekt",
      alt: "Dialogen Paketera projekt i GridScalr med valfria mängdexporter, ritnings-PDF och original-TIF-skanningar avstängda och en notering om att paket kräver skrivbordsappen i webbläsarens reservläge.",
      description:
        "Paketera projektet och dess ritningar som en standard-ZIP med manifest och kontrollsummor; rapporter och originalskanningar är valfria.",
    },
  },
  {
    file: "split-view.png",
    title: "Reference view",
    alt: "GridScalr with a primary editable canvas and a read-only reference pane showing the same calibrated floor plan at the same pan and zoom, with a source selector for Same page, Revision and Drawing.",
    description:
      "A read-only reference pane follows the primary canvas while keeping edits, selection and undo in one place. Switch its source between the same page, a saved revision or a raw PDF drawing.",
    sv: {
      title: "Referensvy",
      alt: "GridScalr med en primär redigerbar yta och en skrivskyddad referenspanel som visar samma kalibrerade planlösning med samma panorering och zoom och med en källväljare för Samma sida, Revision och Ritning.",
      description:
        "En skrivskyddad referenspanel följer den primära ytan medan redigering, markering och ångra stannar på ett ställe. Växla dess källa mellan samma sida, en sparad revision eller en rå PDF-ritning.",
    },
  },
  {
    file: "compare.png",
    title: "Revision or drawing comparison",
    alt: "GridScalr comparing the current takeoff with a reference revision in overlay mode, with a differences panel showing changed, added and removed items.",
    description:
      "Load a reference revision without merging it, switch between side-by-side and overlay, and export a comparison PDF. A raw PDF drawing reference keeps the visuals and export without a markup diff.",
    sv: {
      title: "Jämförelse av revision eller ritning",
      alt: "GridScalr som jämför den aktuella mängdningen med en referensrevision i överläggningsläge, med en panel för skillnader som visar ändrade, tillagda och borttagna objekt.",
      description:
        "Ladda en referensrevision utan att slå samman den, växla mellan sida vid sida och överläggning och exportera en jämförelse-PDF. En rå PDF-ritning som referens behåller bilderna och exporten utan en markeringsskillnad.",
    },
  },
  {
    file: "search.png",
    title: "Full-text search",
    alt: "GridScalr search panel with a text query, page results and a highlighted match on the drawing.",
    description: "Search the PDF text layer across every page and jump to a highlighted result.",
    sv: {
      title: "Sök text",
      alt: "Sökpanelen i GridScalr med en textsökning, resultat per sida och en markerad träff på ritningen.",
      description: "Sök i PDF:ens textlager på alla sidor och hoppa till ett markerat resultat.",
    },
  },
  {
    file: "workflows-help.png",
    title: "Workflows in the help dialog",
    alt: "The GridScalr Help dialog open on the Workflows tab with guides for operations technicians and technical property managers.",
    description: "Task-oriented workflows sit beside the full user guide, shortcuts and About.",
    sv: {
      title: "Arbetsflöden i hjälpdialogen",
      alt: "Hjälpdialogen i GridScalr öppen på fliken Arbetsflöden med guider för drifttekniker och tekniska fastighetsförvaltare.",
      description:
        "Uppgiftsinriktade arbetsflöden ligger bredvid den fullständiga användarguiden, kortkommandon och Om.",
    },
  },
  {
    file: "preferences-data.png",
    title: "Preferences — Data",
    alt: "The GridScalr Preferences dialog on the Data category with autosave recovery controls, rolling backup retention and the Open backup manager action.",
    description:
      "Autosave, rolling backups and recovery records are app-level settings and local recovery data stored on this computer, never in the project file.",
    sv: {
      title: "Inställningar – Data",
      alt: "Dialogen Inställningar i GridScalr på kategorin Data med kontroller för autosparning, bevarande av rullande säkerhetskopior och åtgärden Öppna säkerhetskopiering…",
      description:
        "Autosparning, rullande säkerhetskopior och återställningsposter är appinställningar och lokal återställningsdata som sparas på den här datorn, aldrig i projektfilen.",
    },
  },
  {
    file: "recovery-center.png",
    title: "Recovery center",
    alt: "The GridScalr Recovery center on the Autosaves tab with a stored autosave record for the open project showing its save time, size and status, plus the Checkpoints tab.",
    description:
      "One dialog for every local autosave and structural checkpoint, with explicit restore and delete.",
    sv: {
      title: "Återställningscenter",
      alt: "Återställningscentret i GridScalr på fliken Autosparningar med en lagrad autosparningspost för det öppna projektet som visar tidpunkt, storlek och status, plus fliken Kontrollpunkter.",
      description:
        "En dialog för alla lokala autosparningar och strukturella kontrollpunkter, med uttrycklig återställning och borttagning.",
    },
  },
  {
    file: "status-popover.png",
    title: "Project status popover",
    alt: "The GridScalr project status popover with the last save and backup state, autosave interval, validation warnings, the recovery record and the backup, recovery, doctor and conflicted-copy actions.",
    description:
      "The saved/unsaved chip opens a live summary with backup, recovery, doctor and conflicted-copy actions.",
    sv: {
      title: "Projektstatusruta",
      alt: "Projektstatusrutan i GridScalr med senaste spar- och säkerhetskopieringsstatus, autosparningsintervall, valideringsvarningar, återställningsposten och åtgärderna för säkerhetskopia, återställning, projektdoktor och konflikterade kopior.",
      description:
        "Chippet för sparat/osparat öppnar en aktuell sammanfattning med åtgärder för säkerhetskopia, återställning, projektdoktor och konflikterade kopior.",
    },
  },
  {
    file: "fields.png",
    title: "Custom fields",
    alt: "The GridScalr Custom fields dialog over the Takeoff workspace Definitions Fields section, with the Fields tab set to Measurement scope and listing the Fire class and Condition fields.",
    description:
      "Define typed property data once in the field editor and group it into field sets; measurement fields are filled in Properties and space fields in the Spaces view form.",
    sv: {
      title: "Anpassade fält",
      alt: "Dialogen Anpassade fält i GridScalr ovanpå avsnittet Fält i mängdningsarbetsytans Definitioner, med fliken Fält inställd på omfattningen Mätning och listan över fälten Fire class och Condition.",
      description:
        "Definiera typade egenskapsdata en gång i fältredigeraren och gruppera dem i fältuppsättningar; mätningsfält fylls i i Egenskaper och utrymmesfält i utrymmesformuläret i vyn Utrymmen.",
    },
  },
  {
    file: "takeoff-settings-fields.png",
    title: "Takeoff workspace — Definitions: Fields",
    alt: "The GridScalr Takeoff workspace Definitions Fields section listing the Fire class and Condition measurement fields with their applies-to rules and the Fire data field set, with the Manage fields action and the field definition inspector.",
    description:
      "Fields and field sets live in the Takeoff workspace Definitions Fields section; Manage fields… opens the same field editor the inspector uses, and each field set can be saved as a Tool Chest field-set tool.",
    sv: {
      title: "Mängdningsarbetsyta – Definitioner: Fält",
      alt: "Avsnittet Fält i Definitioner i GridScalrs mängdningsarbetsyta som listar mätfälten Fire class och Condition med deras gäller-regler och fältuppsättningen Fire data, med åtgärden Hantera fält… och inspektören för fältdefinitionen.",
      description:
        "Fält och fältuppsättningar ligger i avsnittet Fält under mängdningsarbetsytans Definitioner; Hantera fält… öppnar samma fältredigerare som inspektören använder, och varje fältuppsättning kan sparas som ett fältuppsättningsverktyg i Verktygslådan.",
    },
  },
  {
    file: "fields-inspector.png",
    title: "Custom field values in Properties",
    alt: "The GridScalr Properties panel for the selected Warehouse floor area with the Fields section showing Fire class EI30 and Condition Good values, the Fire data field set and the two-values-applied confirmation.",
    description:
      "Fields are filled on the selected measurement with the control that matches the field type; applying a field set fills only empty fields and never overwrites existing values.",
    sv: {
      title: "Anpassade fältvärden i Egenskaper",
      alt: "Panelen Egenskaper i GridScalr för den valda golvytan Warehouse floor med avsnittet Fält som visar värdet EI30 för Fire class och värdet Good för Condition, fältuppsättningen Fire data och bekräftelsen att två värden fylldes i från fältuppsättningen.",
      description:
        "Fält fylls i på den valda mätningen med kontrollen som motsvarar fälttypen; att tillämpa en fältuppsättning fyller bara tomma fält och skriver aldrig över befintliga värden.",
    },
  },
  {
    file: "spaces.png",
    title: "Takeoff workspace — Spaces",
    alt: "The GridScalr Takeoff workspace Spaces view with the space tree for Main building, Ground floor and two rooms in the left rail, the full space form in the centre and the linked area measurements inspector on the right showing the selected Office room's manual area.",
    description:
      "Buildings, floors, rooms and zones keep their area derived from the linked area measurements, with manual area as the fallback only while nothing is linked; the full space form edits type, parent, room number, floor, usage, status, area source and page.",
    sv: {
      title: "Mängdningsarbetsyta – Utrymmen",
      alt: "Vyn Utrymmen i GridScalrs mängdningsarbetsyta med utrymmesträdet för Main building, Ground floor och två rum i vänsterpanelen, hela utrymmesformuläret i mitten och inspektören för kopplade areamätningar till höger med det valda rummet Office och dess manuella area.",
      description:
        "Byggnader, våningar, rum och zoner får sin area härledd från de kopplade areamätningarna, med manuell area som reserv endast medan ingenting är kopplat; hela utrymmesformuläret redigerar typ, överordnat, rumsnummer, våning, användning, status, areakälla och sida.",
    },
  },
  {
    file: "takeoff-tab.png",
    title: "Takeoff dock",
    alt: "The GridScalr compact Takeoff dock on the drawing with the Rooms, Area, Walls and Doors key figures, a Room schedule picker and a short read-only preview of the selected takeoff table, plus Open workspace and the Definitions gear.",
    description:
      "The dock is a read-only preview: key figures, a saved-table picker and limited preview rows computed live from the project, with no create, place or export actions; opening it writes nothing.",
    sv: {
      title: "Mängdningsdockan",
      alt: "Den kompakta mängdningsdockan i GridScalr ovanpå ritningen med nyckeltalen Rum, Area, Väggar och Dörrar, en väljare för mängdscheman och en kort skrivskyddad förhandsvisning av det valda mängdschemat, plus Öppna arbetsyta och kugghjulet för Definitioner.",
      description:
        "Dockan är en skrivskyddad förhandsvisning: nyckeltal, en väljare för sparade mängdscheman och ett begränsat antal förhandsvisningsrader beräknade live från projektet, utan åtgärder för att skapa, placera eller exportera; att öppna den skriver ingenting.",
    },
  },
  {
    file: "takeoff-preview.png",
    title: "Takeoff dock preview without a saved table",
    alt: "The GridScalr compact Takeoff dock on the drawing with no saved takeoff tables, showing the four key figures and the built-in read-only preview table of visible measurements by category.",
    description:
      "Opening the dock shows the built-in preview without creating anything; the standard takeoff table exists only after an explicit create action in the Takeoff workspace.",
    sv: {
      title: "Förhandsvisning i mängdningsdockan utan sparat mängdschema",
      alt: "Den kompakta mängdningsdockan i GridScalr ovanpå ritningen utan sparade mängdscheman, med de fyra nyckeltalen och den inbyggda skrivskyddade förhandsvisningstabellen över synliga mätningar per kategori.",
      description:
        "Att öppna dockan visar den inbyggda förhandsvisningen utan att skapa något; standardmängdschemat finns först efter en uttrycklig skapaåtgärd i mängdningsarbetsytan.",
    },
  },
  {
    file: "takeoff-standard-table.png",
    title: "Takeoff table in the Schedules view",
    alt: "The GridScalr Takeoff workspace Schedules view with a saved Takeoff table listing one row per item in Label, Category, Value and Unit columns, with the schedule filters and the Row basis inspector.",
    description:
      "A saved takeoff table is an ordinary definition over live project data: columns, filters, grouping and totals are edited in the builder, and each row's basis stays inspectable in the workspace.",
    sv: {
      title: "Mängdschema i vyn Mängdscheman",
      alt: "Vyn Mängdscheman i GridScalrs mängdningsarbetsyta med ett sparat mängdschema som listar en rad per objekt i kolumnerna Etikett, Kategori, Värde och Enhet, med schemats filter och inspektören Radens underlag.",
      description:
        "Ett sparat mängdschema är en vanlig definition över projektets levande data: kolumner, filter, gruppering och totaler redigeras i byggaren, och varje rads underlag förblir granskningsbart i arbetsytan.",
    },
  },
  {
    file: "schedule-builder.png",
    title: "Takeoff table builder",
    alt: "The GridScalr Edit takeoff table dialog over the Schedules view with Save and More actions in the header, the saved status, source and name, per-item or grouped rows, visible columns and a live preview beside the controls.",
    description:
      "Save is the only primary action in the builder header beside the close control; Duplicate and Delete live under More actions, while columns, grouping, sorting, filters and totals use the real takeoff table engine and the preview stays visible beside the controls.",
    sv: {
      title: "Mängdschemabyggare",
      alt: "Dialogen Redigera mängdschema i GridScalr ovanpå vyn Mängdscheman med Spara och Fler åtgärder i huvudet, statusen Sparat, källa och namn, radläget Per objekt eller Grupperad, synliga kolumner och en live-förhandsvisning bredvid kontrollerna.",
      description:
        "Spara är den enda primära åtgärden i byggarens huvud bredvid stängkontrollen; Duplicera och Ta bort ligger under Fler åtgärder, medan kolumner, gruppering, sortering, filter och totaler använder den verkliga mängdschemamotorn och förhandsvisningen förblir synlig bredvid dem.",
    },
  },
  {
    file: "takeoff-settings-cards.png",
    title: "Takeoff workspace — Definitions: Key figures",
    alt: "The GridScalr Takeoff workspace Definitions Key figures section with the Rooms, Area, Walls and Doors key figures, their visibility switches and the Fed by category list for Walls and count-type list for Doors, plus the Add key figure action and key figure inspector.",
    description:
      "The workspace does not repeat the KPI cards: visible key figures appear in the drawing dock, and Definitions Key figures sets their visibility and Fed by sources; category and count key figures read the ticked categories or count types, never a name, while Rooms and Area read the space register.",
    sv: {
      title: "Mängdningsarbetsyta – Definitioner: Nyckeltal",
      alt: "Avsnittet Nyckeltal i Definitioner i GridScalrs mängdningsarbetsyta med nyckeltalen Rum, Area, Väggar och Dörrar, deras synlighetsomkopplare och listan Matas av för kategorier till Väggar och antalstyper till Dörrar, plus åtgärden Lägg till nyckeltal och inspektören för nyckeltalet.",
      description:
        "Arbetsytan upprepar inte KPI-korten: de synliga nyckeltalen visas i ritningens docka, och Definitioner → Nyckeltal styr deras synlighet och Matas av-källor; nyckeltal för kategorier och antalstyper läser de markerade kategorierna eller antalstyperna, aldrig ett namn, medan Rum och Area läser utrymmesregistret.",
    },
  },
  {
    file: "takeoff-settings-tables.png",
    title: "Takeoff workspace — Schedules",
    alt: "The GridScalr Takeoff workspace Schedules view with saved schedules in the left rail, header actions New takeoff job…, Edit takeoff table…, Place on drawing… and More actions, session filters and columns over the live table, and the Row basis inspector.",
    description:
      "Schedules is the home of saved takeoff tables, templates and placement; opening the view never creates a table, filters, columns and grouping are session-only overrides, and persistent edits go through the Edit takeoff table builder.",
    sv: {
      title: "Mängdningsarbetsyta – Mängdscheman",
      alt: "Vyn Mängdscheman i GridScalrs mängdningsarbetsyta med sparade mängdscheman i vänsterpanelen, huvudåtgärderna Nytt mängdjobb…, Redigera mängdschema…, Placera på ritning… och Fler åtgärder, sessionsfilter och kolumner över den levande tabellen samt inspektören Radens underlag.",
      description:
        "Mängdscheman är hemmet för sparade mängdscheman, mallar och placering; att öppna vyn skapar aldrig ett schema. Filter, kolumner och gruppering är bara sessionens överstyrningar, och beständiga ändringar sker i byggaren Redigera mängdschema…",
    },
  },
  {
    file: "placed-table.png",
    title: "Takeoff table placed on a drawing",
    alt: "A live takeoff table placed on a calibrated floor plan and selected, showing its placed-table controls in Properties: edit and change row range, show-header and show-totals switches, the row-overflow warning and Continue on a new table.",
    description:
      "A placed table is a live drawing item: it moves, resizes, rotates, locks, hides and exports with the page, and updates when the takeoff table definition or project data changes.",
    sv: {
      title: "Mängdschema placerat på en ritning",
      alt: "Ett live-mängdschema placerat på en kalibrerad planlösning och markerat, med kontrollerna för placering i Egenskaper: Redigera mängdschema… och Byt radintervall…, omkopplarna Visa rubrikraden och Visa totalsumma, varningen för radöverskridande och Fortsätt på ny tabell.",
      description:
        "En placerad tabell är ett levande ritobjekt: den flyttas, ändrar storlek, roterar, låses, döljs och exporteras med sidan, och uppdateras när mängdschemats definition eller projektets data ändras.",
    },
  },
  {
    file: "schedule-csv.png",
    title: "Takeoff table CSV import",
    alt: "The GridScalr Import takeoff table CSV dialog over the Schedules view with the file schedule.csv, a summary of changed, unchanged and rejected rows, the changed row with before and after values and the Apply 1 changed row action.",
    description:
      "A CSV from Excel is checked in a dry run before one confirmed import is applied as one undo step; only existing rows are updated and nothing is created.",
    sv: {
      title: "CSV-import av mängdschema",
      alt: "Dialogen Importera mängdschema-CSV i GridScalr ovanpå vyn Mängdscheman med filen schedule.csv, en sammanfattning av ändrade, oförändrade och avvisade rader, den ändrade raden med värden före och efter samt åtgärden Använd 1 ändrad rad.",
      description:
        "En CSV från Excel kontrolleras i en torrkörning innan en bekräftad import tillämpas i ett enda ångrasteg; endast befintliga rader uppdateras och ingenting skapas.",
    },
  },
  {
    file: "tool-chest-manager.png",
    title: "Manage Tool Chest",
    alt: "The GridScalr Manage Tool Chest workspace window on the Library tab with both Project and This computer homes and a set in the filter tree, gallery cards for image, SVG and selection tools, and the set overview inspector.",
    description:
      "One movable workspace window manages sets, subgroups, tools, imports, exports, packages, storage and help with the shared V5 dialog layout.",
    sv: {
      title: "Hantera verktygslådan",
      alt: "Arbetsfönstret Hantera verktygslådan i GridScalr på fliken Bibliotek med hemmen Projektet och Den här datorn och ett set i filträdet, portföljkort för bild-, SVG- och urvalsverktyg samt inspektören för setöversikt.",
      description:
        "Ett flyttbart arbetsfönster hanterar set, undergrupper, verktyg, import, export, paket, lagring och hjälp med den gemensamma V5-dialoglayouten.",
    },
  },
];

/** Flat manifest entries for one locale: English by default, the `sv` strings for `sv`. */
export function shotsForLocale(locale = "en") {
  if (locale === "en") {
    return shots.map(({ sv: _sv, ...shot }) => shot);
  }
  if (locale === "sv") {
    return shots.map((shot) => ({ file: shot.file, ...shot.sv }));
  }
  throw new Error(`Unsupported screenshot locale "${locale}". Supported: en, sv.`);
}

/**
 * True when a localized entry copies the English title, alt and description
 * verbatim — the whole-entry copy the docs check rejects. A single field
 * may legitimately match (a proper noun such as a product or fixture name)
 * as long as the entry as a whole is translated.
 */
export function isCopiedEnglishMetadata(localized, english) {
  return Boolean(
    localized &&
    english &&
    localized.title &&
    localized.title === english.title &&
    localized.alt === english.alt &&
    localized.description === english.description,
  );
}
