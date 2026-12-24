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
    alt: "GridScalr showing a calibrated industrial floor plan with warehouse, office and workshop measurements and the Properties panel.",
    description:
      "A calibrated industrial takeoff with rectangle areas, counts, a deduction and drawing annotations.",
    sv: {
      title: "Mätning och mängdning",
      alt: "GridScalr med en kalibrerad industriritning över en planlösning med mätningar för lager, kontor och verkstad samt panelen Egenskaper.",
      description:
        "En kalibrerad industrimängdning med rektangulära areor, antal objekt, ett avdrag och anteckningar på ritningen.",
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
    alt: "The GridScalr Edit calibration dialog for page 1, showing a 10 m reference length, a unit selector, and the option to update existing measurements while the calibration line stays visible on the plan.",
    description:
      "Calibrate a page against a known dimension or enter a printed scale, then lock it against accidental changes.",
    sv: {
      title: "Kalibrering",
      alt: "Dialogen Redigera kalibrering i GridScalr för sida 1, med en referenslängd på 10 m, en enhetsväljare och alternativet att uppdatera befintliga mätningar medan kalibreringslinjen syns på ritningen.",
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
    alt: "The GridScalr Order dialog showing gross, deduction, net, waste and order quantities by category and room.",
    description: "Live order quantities with deductions, waste and rounding for procurement.",
    sv: {
      title: "Beställning",
      alt: "Dialogen Beställning i GridScalr med brutto, avdrag, netto, spill och beställningsmängder per kategori och rum.",
      description: "Aktuella beställningsmängder med avdrag, spill och avrundning för upphandling.",
    },
  },
  {
    file: "takeoff-settings-objects.png",
    title: "Takeoff settings — Objects",
    alt: "The GridScalr Takeoff settings Objects tab with measured categories and counted types grouped under Measured objects and Counted objects subheads, including a custom Socket type and its glyph picker.",
    description:
      "Measured and counted objects share one list, and each counted object chooses the vector glyph used on the plan and in exports.",
    sv: {
      title: "Mängdning – inställningar: Objekt",
      alt: "Fliken Objekt under Mängdning – inställningar i GridScalr med uppmätta kategorier och antalstyper grupperade under rubrikerna Uppmätta objekt och Räknade objekt, inklusive en egen antalstyp med namnet Socket och dess symbolväljare.",
      description:
        "Uppmätta och räknade objekt delar en lista, och varje räknat objekt väljer den vektorsymbol som används på ritningen och i exporten.",
    },
  },
  {
    file: "count-schedule.png",
    title: "Count schedule",
    alt: "The GridScalr Markups table grouped by count type with the Count type column visible and count rows for doors, windows and fixtures.",
    description:
      "Group the Markups table by count type to review a door, window or fixture schedule without custom columns.",
    sv: {
      title: "Antalstabell",
      alt: "Markeringstabellen i GridScalr grupperad efter antalstyp med kolumnen Antalstyp synlig och rader för dörrar, fönster och fixturer.",
      description:
        "Gruppera Markeringar-tabellen efter antalstyp för att granska en tabell över dörrar, fönster eller fixturer utan egna kolumner.",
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
    alt: "The GridScalr symbol library opened from the tool rail, with searchable fire, evacuation, HVAC, electrical, building and waste symbols, a selected extinguisher on the plan and Markups grouped by symbol category and status.",
    description:
      "Place vector facility symbols with category colours, rotation and inspection status, then review them in the Markups list.",
    sv: {
      title: "Symbolbibliotek",
      alt: "Symbolbiblioteket i GridScalr öppnat från verktygslisten, med sökbara symboler för brand, utrymning, ventilation, el, byggnad och avfall, en vald brandsläckare på ritningen och Markeringar grupperade efter symbolkategori och status.",
      description:
        "Placera vektorsymboler för anläggningar med kategorifärger, rotation och besiktningsstatus och granska dem sedan i Markeringslistan.",
    },
  },
  {
    file: "images.png",
    title: "Embedded images",
    alt: "The GridScalr plan with an embedded inspection photo of a loading dock selected, showing image handles and the Properties panel with image mode, opacity and rotation controls.",
    description:
      "Embed PNG or JPEG photos in a project, place them above the PDF or below markups, and adjust size, rotation and opacity.",
    sv: {
      title: "Inbäddade bilder",
      alt: "Ritningen i GridScalr med ett inbäddat inspektionsfoto av en lastkaj markerat, med bildhandtag och panelen Egenskaper med kontroller för bildläge, opacitet och rotation.",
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
    alt: "The GridScalr Preferences dialog on the Data category with autosave controls, rolling backup retention, the recovery center action and the recent-file list.",
    description:
      "Autosave, rolling backups and recovery records are app-level preferences stored on this computer, never in the project file.",
    sv: {
      title: "Inställningar – Data",
      alt: "Dialogen Inställningar i GridScalr på kategorin Data med kontroller för autosparning, bevarande av rullande säkerhetskopior, åtgärden för återställningscentret och listan över senaste filer.",
      description:
        "Autosparning, rullande säkerhetskopior och återställningsposter är appinställningar som sparas på den här datorn, aldrig i projektfilen.",
    },
  },
  {
    file: "recovery-center.png",
    title: "Recovery center",
    alt: "The GridScalr Recovery center listing stored autosaves and checkpoints with their time, size, project and base-version state.",
    description:
      "One dialog for every local autosave and structural checkpoint, with explicit restore and delete.",
    sv: {
      title: "Återställningscenter",
      alt: "Återställningscentret i GridScalr som listar lagrade autosparningar och kontrollpunkter med tidpunkt, storlek, projekt och tillstånd för basfilversionen.",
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
    alt: "The GridScalr Custom fields dialog with measurement-scope Fire class and Condition fields, a typed value editor and a Fire data field set.",
    description:
      "Define typed property data once, then fill it in for each measurement from Properties.",
    sv: {
      title: "Anpassade fält",
      alt: "Dialogen Anpassade fält i GridScalr med fälten Fire class och Condition för mätningar, en redigerare för typade värden och en fältuppsättning för branddata.",
      description:
        "Definiera typade egenskapsdata en gång och fyll sedan i dem för varje mätning i Egenskaper.",
    },
  },
  {
    file: "takeoff-settings-fields.png",
    title: "Takeoff settings — Fields",
    alt: "The GridScalr Takeoff settings Fields tab listing the measurement and space fields with their applies-to rules and the field sets, with the Manage fields action.",
    description:
      "Fields and field sets live in the Takeoff settings hub; the editor and its rules are the same one the inspector uses.",
    sv: {
      title: "Mängdning – inställningar: Fält",
      alt: "Fliken Fält under Mängdning – inställningar i GridScalr som listar mät- och utrymmesfälten med deras regler för tillämparområde och fältuppsättningarna, med åtgärden Hantera fält.",
      description:
        "Fält och fältuppsättningar ligger i hubben Mängdning – inställningar; redigeraren och dess regler är samma som Egenskaper använder.",
    },
  },
  {
    file: "fields-inspector.png",
    title: "Custom field values in Properties",
    alt: "The GridScalr Properties panel for a selected floor area with the Fields section showing a Fire class text value and a Condition choice, plus the field-set action.",
    description:
      "Fields are filled on the selected measurement with the control that matches the field type.",
    sv: {
      title: "Anpassade fältvärden i Egenskaper",
      alt: "Panelen Egenskaper i GridScalr för en vald golvyta med avsnittet Fält som visar ett textvärde för Fire class och ett val för Condition samt åtgärden för fältuppsättning.",
      description: "Fält fylls i på den valda mätningen med kontrollen som motsvarar fälttypen.",
    },
  },
  {
    file: "spaces.png",
    title: "Space register",
    alt: "The GridScalr Spaces dialog with a building, a floor and two rooms, a measured area badge and a manual area badge.",
    description:
      "Buildings, floors, rooms and zones keep their area derived from the area measurements linked to them.",
    sv: {
      title: "Utrymmen",
      alt: "Dialogen Utrymmen i GridScalr med en byggnad, ett våningsplan och två rum, ett mätt areamärke och ett manuellt areamärke.",
      description:
        "Byggnader, våningsplan, rum och zoner får sin area härledd från areamätningarna som är kopplade till dem.",
    },
  },
  {
    file: "takeoff-tab.png",
    title: "Takeoff tab",
    alt: "The GridScalr Takeoff tab with Rooms, Area, Walls and Doors cards, a takeoff table picker showing Room schedule, page and space filters, and a live table of rooms.",
    description:
      "Four live KPI cards and a takeoff table in the right dock, computed from the project data.",
    sv: {
      title: "Fliken Mängdning",
      alt: "Fliken Mängdning i GridScalr med korten Rum, Area, Väggar och Dörrar, en väljare för mängdtabeller som visar Rumsschema, sid- och utrymmesfilter och en aktuell tabell över rum.",
      description:
        "Fyra aktuella nyckeltalspaneler och en mängdtabell i den högra rutan, beräknade från projektdata.",
    },
  },
  {
    file: "takeoff-preview.png",
    title: "Takeoff preview without a table",
    alt: "The GridScalr Takeoff tab with the four KPI cards and the labelled Preview – cannot be placed state, offering Create takeoff table and Create takeoff table and place….",
    description:
      "Opening the tab writes nothing. The standard takeoff table exists only after the explicit create action.",
    sv: {
      title: "Förhandsvisning av mängdning utan tabell",
      alt: "Fliken Mängdning i GridScalr med de fyra nyckeltalspanelerna och tillståndet Förhandsvisning – kan inte placeras, som erbjuder Skapa mängdschema och Skapa mängdschema och placera….",
      description:
        "Att öppna fliken skriver ingenting. Standardmängdtabellen finns först efter den uttryckliga åtgärden att skapa den.",
    },
  },
  {
    file: "takeoff-standard-table.png",
    title: "Standard takeoff table",
    alt: "The GridScalr Takeoff tab showing the Standard takeoff table with Object, Count, Unit and Value columns and one row per item.",
    description:
      "The standard table is an ordinary takeoff table: one row per item, created in one undo step and editable in the builder.",
    sv: {
      title: "Standardmängdtabell",
      alt: "Fliken Mängdning i GridScalr som visar standardmängdtabellen med kolumnerna Objekt, Antal, Enhet och Värde och en rad per objekt.",
      description:
        "Standardtabellen är en vanlig mängdtabell: en rad per objekt, skapad i ett enda ångrasteg och redigerbar i byggaren.",
    },
  },
  {
    file: "schedule-builder.png",
    title: "Takeoff table builder",
    alt: "The GridScalr takeoff table builder with a text-only Save in the dialog header, Duplicate and Delete in the More actions menu, plus name, measurement source, columns, grouping, sorting, totals, filters and a live preview beside the controls.",
    description:
      "Save is the only primary header action beside Close, with Duplicate and Delete behind the More actions menu, while the columns, grouping, sorting, filters and totals use the real takeoff table engine and the preview stays visible beside them.",
    sv: {
      title: "Byggare för mängdtabeller",
      alt: "Byggaren för mängdtabeller i GridScalr med en textendast Spara i dialoghuvudet, Duplicera och Ta bort i menyn Fler åtgärder samt namn, mätkälla, kolumner, gruppering, sortering, totalsummor, filter och en aktuell förhandsvisning bredvid kontrollerna.",
      description:
        "Spara är den enda primära huvudåtgärden bredvid Stäng, med Duplicera och Ta bort bakom menyn Fler åtgärder, medan kolumner, gruppering, sortering, filter och totalsummor använder den verkliga mängdtabellmotorn och förhandsvisningen förblir synlig bredvid dem.",
    },
  },
  {
    file: "takeoff-settings-cards.png",
    title: "Takeoff settings — Key figures",
    alt: "The GridScalr Takeoff settings Key figures tab with the four key figures, their visibility switches and the Fed by lists for Walls categories and Doors count types.",
    description:
      "A key figure reads the categories or count types ticked under Fed by, never a name.",
    sv: {
      title: "Mängdning – inställningar: Nyckeltal",
      alt: "Fliken Nyckeltal under Mängdning – inställningar i GridScalr med de fyra nyckeltalen, deras synlighetsomkopplare och listorna Matas av för kategorierna Väggar och antalstyperna för Dörrar.",
      description:
        "Ett nyckeltal läser kategorierna eller antalstyperna som markerats under Matas av, aldrig ett namn.",
    },
  },
  {
    file: "takeoff-settings-tables.png",
    title: "Takeoff settings — Tables",
    alt: "The GridScalr Takeoff settings Tables tab listing the saved takeoff tables with Edit, Duplicate and Delete, and the New takeoff table action.",
    description:
      "Saved takeoff tables are managed in the hub, which never creates a table by opening.",
    sv: {
      title: "Mängdning – inställningar: Tabeller",
      alt: "Fliken Tabeller under Mängdning – inställningar i GridScalr som listar de sparade mängdtabellerna med Redigera, Duplicera och Ta bort samt åtgärden Ny mängdtabell.",
      description:
        "Sparade mängdtabeller hanteras i hubben, som aldrig skapar en tabell när den öppnas.",
    },
  },
  {
    file: "placed-table.png",
    title: "Takeoff table placed on a drawing",
    alt: "A takeoff table placed on a calibrated floor plan and selected, with its row range, header and totals in the Properties panel.",
    description:
      "A placed table is a live drawing item: it moves, resizes, locks, hides and exports with the page.",
    sv: {
      title: "Mängdtabell placerad på en ritning",
      alt: "En mängdtabell placerad på en kalibrerad planlösning och markerad, med dess radintervall, rubrik och totalsummor i panelen Egenskaper.",
      description:
        "En placerad tabell är ett aktuellt ritobjekt: den flyttas, ändrar storlek, låses, döljs och exporteras med sidan.",
    },
  },
  {
    file: "schedule-csv.png",
    title: "Takeoff table CSV import",
    alt: "The GridScalr Import takeoff table CSV dialog with a changed row, before and after values, unchanged rows and the apply action.",
    description:
      "A CSV from Excel is checked in a dry run before one confirmed import is applied as one undo step.",
    sv: {
      title: "CSV-import av mängdtabell",
      alt: "Dialogen Importera mängdschema-CSV i GridScalr med en ändrad rad, värden före och efter, oförändrade rader och tillämpaåtgärden.",
      description:
        "En CSV från Excel kontrolleras i en provkörning innan en bekräftad import tillämpas i ett enda ångrasteg.",
    },
  },
  {
    file: "tool-chest-manager.png",
    title: "Manage Tool Chest",
    alt: "The GridScalr Manage Tool Chest workspace dialog on the Library tab with both homes and a set in the filter tree, gallery cards for image, SVG and selection tools, and the inspector.",
    description:
      "One movable workspace window manages sets, subgroups, tools, imports, exports, packages, storage and help with the shared V5 dialog layout.",
    sv: {
      title: "Hantera verktygslådan",
      alt: "Arbetsdialogen Hantera verktygslådan i GridScalr på fliken Bibliotek med båda hemmen och ett set i filträdet, portföljkort för bild-, SVG- och urvalsverktyg samt inspektören.",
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
