/** Screenshot title, alt text and description for the manifest and the docs. */
export const shots = [
  {
    file: "hero.png",
    title: "Measurement takeoff",
    alt: "GridScalr showing a calibrated industrial floor plan with warehouse, office and workshop measurements and the Properties panel.",
    description:
      "A calibrated industrial takeoff with rectangle areas, counts, a deduction and drawing annotations.",
  },
  {
    file: "theme-medium-grey.png",
    title: "Default (medium gray) theme",
    alt: "GridScalr with the medium gray interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "The default neutral mid-gray theme with the jade accent.",
  },
  {
    file: "theme-light-green.png",
    title: "Light theme",
    alt: "GridScalr with the light interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "A cool light theme with white panels for bright rooms.",
  },
  {
    file: "theme-light-grey.png",
    title: "Light Gray theme",
    alt: "GridScalr with the light gray interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "A neutral grey light theme with white inputs and a blue accent.",
  },
  {
    file: "theme-dark-grey.png",
    title: "Dark Gray theme",
    alt: "GridScalr with the dark gray interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "Low-chroma dark chrome with the jade accent.",
  },
  {
    file: "theme-jade.png",
    title: "Dark Jade theme",
    alt: "GridScalr with the original dark jade interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "The original dark palette with the jade accent.",
  },
  {
    file: "theme-navy.png",
    title: "Navy theme",
    alt: "GridScalr with the navy interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "Blue-shifted dark chrome with the jade accent.",
  },
  {
    file: "theme-slate.png",
    title: "Slate theme",
    alt: "GridScalr with the slate interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "Blue-grey chrome with white text and a muted steel accent.",
  },
  {
    file: "theme-graphite.png",
    title: "Graphite theme",
    alt: "GridScalr with the graphite interface theme, a calibrated industrial floor plan and the Properties panel.",
    description: "Near-black neutral chrome with a muted steel accent.",
  },
  {
    file: "measure.png",
    title: "Measure and annotate",
    alt: "GridScalr with the Length tool active, the Layers panel open and a compact New measurement summary in the context bar, with Properties on the right.",
    description: "Measurement and drawing tools share one canvas but stay on separate layer types.",
  },
  {
    file: "measure-flyout.png",
    title: "Measurement flyout",
    alt: "The GridScalr measurement flyout with category, room, area shape, area mode and target layer beside the active Area tool.",
    description: "One flyout owns the New measurement settings and the page-scoped target layer.",
  },
  {
    file: "calibration.png",
    title: "Calibration",
    alt: "The GridScalr Edit calibration dialog for page 1, showing a 10 m reference length, a unit selector, and the option to update existing measurements while the calibration line stays visible on the plan.",
    description:
      "Calibrate a page against a known dimension or enter a printed scale, then lock it against accidental changes.",
  },
  {
    file: "markups.png",
    title: "Markups and layers",
    alt: "GridScalr Layers panel with a revision cloud around a loading dock, a callout at the entrance and an inspected stamp.",
    description: "Revision clouds, callouts and status stamps live on drawing layers.",
  },
  {
    file: "layers.png",
    title: "Expanded layer items",
    alt: "GridScalr Layers panel with page-scoped layers, a measurement layer expanded to show items on the current page, and the Add/Deduct switch in the context bar.",
    description:
      "Expand a layer to inspect every item, select it on the plan and choose additive or deduction areas.",
  },
  {
    file: "layers-light-green.png",
    title: "Layers in the light theme",
    alt: "GridScalr Layers panel in the Light Green theme with the drawing layer section, the expanded measurement layer section and its footer actions on a light inset surface.",
    description:
      "Layer sections follow every palette; the light theme uses its own inset instead of a dark surface.",
  },
  {
    file: "operation-card.png",
    title: "Operation card sheet",
    alt: "GridScalr showing an A3 operation card sheet with schematic symbols for heat exchanger, fans, valves and dampers, the drawing layers and the sheet title block.",
    description:
      "Draw operation cards with the schematic symbol library, sheet templates and page-scoped layers.",
  },
  {
    file: "quantities.png",
    title: "Order",
    alt: "The GridScalr Order dialog showing gross, deduction, net, waste and order quantities by category and room.",
    description: "Live order quantities with deductions, waste and rounding for procurement.",
  },
  {
    file: "takeoff-settings-objects.png",
    title: "Takeoff settings — Objects",
    alt: "The GridScalr Takeoff settings Objects tab with measured categories and counted types grouped under Measured objects and Counted objects subheads, including a custom Socket type and its glyph picker.",
    description:
      "Measured and counted objects share one list, and each counted object chooses the vector glyph used on the plan and in exports.",
  },
  {
    file: "count-schedule.png",
    title: "Count schedule",
    alt: "The GridScalr Markups table grouped by count type with the Count type column visible and count rows for doors, windows and fixtures.",
    description:
      "Group the Markups table by count type to review a door, window or fixture schedule without custom columns.",
  },
  {
    file: "markups-list.png",
    title: "Markups list",
    alt: "The GridScalr Markups panel with a saved Room review view, building, floor and room groups, and the Name, Type, Page, Layer, Value, Category and Room columns.",
    description:
      "A docked, project-wide list with saved views, configurable columns, grouping, filters, and row navigation.",
  },
  {
    file: "symbols.png",
    title: "Symbol library",
    alt: "The GridScalr symbol library opened from the tool rail, with searchable fire, evacuation, HVAC, electrical, building and waste symbols, a selected extinguisher on the plan and Markups grouped by symbol category and status.",
    description:
      "Place vector facility symbols with category colours, rotation and inspection status, then review them in the Markups list.",
  },
  {
    file: "images.png",
    title: "Embedded images",
    alt: "The GridScalr plan with an embedded inspection photo of a loading dock selected, showing image handles and the Properties panel with image mode, opacity and rotation controls.",
    description:
      "Embed PNG or JPEG photos in a project, place them above the PDF or below markups, and adjust size, rotation and opacity.",
  },
  {
    file: "export.png",
    title: "Drawing export",
    alt: "The GridScalr Drawing PDF export dialog with page range, crop area, layer selection, labels and legend options.",
    description:
      "Export visible markups as a flattened drawing PDF without modifying the source drawing.",
  },
  {
    file: "package.png",
    title: "Project package",
    alt: "The GridScalr Package project dialog with optional quantity exports, drawing PDF and original TIF scans switched off, and a note that packages require the desktop app in the browser fallback.",
    description:
      "Package the project and its drawings as a standard ZIP with a manifest and checksums; reports and original scans stay opt-in.",
  },
  {
    file: "split-view.png",
    title: "Reference view",
    alt: "GridScalr with a primary editable canvas and a read-only reference pane showing the same calibrated floor plan at the same pan and zoom, with a source selector for Same page, Revision and Drawing.",
    description:
      "A read-only reference pane follows the primary canvas while keeping edits, selection and undo in one place. Switch its source between the same page, a saved revision or a raw PDF drawing.",
  },
  {
    file: "compare.png",
    title: "Revision or drawing comparison",
    alt: "GridScalr comparing the current takeoff with a reference revision in overlay mode, with a differences panel showing changed, added and removed items.",
    description:
      "Load a reference revision without merging it, switch between side-by-side and overlay, and export a comparison PDF. A raw PDF drawing reference keeps the visuals and export without a markup diff.",
  },
  {
    file: "search.png",
    title: "Full-text search",
    alt: "GridScalr search panel with a text query, page results and a highlighted match on the drawing.",
    description: "Search the PDF text layer across every page and jump to a highlighted result.",
  },
  {
    file: "workflows-help.png",
    title: "Workflows in the help dialog",
    alt: "The GridScalr Help dialog open on the Workflows tab with guides for operations technicians and technical property managers.",
    description: "Task-oriented workflows sit beside the full user guide, shortcuts and About.",
  },
  {
    file: "preferences-data.png",
    title: "Preferences — Data",
    alt: "The GridScalr Preferences dialog on the Data category with autosave controls, rolling backup retention, the recovery center action and the recent-file list.",
    description:
      "Autosave, rolling backups and recovery records are app-level preferences stored on this computer, never in the project file.",
  },
  {
    file: "recovery-center.png",
    title: "Recovery center",
    alt: "The GridScalr Recovery center listing stored autosaves and checkpoints with their time, size, project and base-version state.",
    description:
      "One dialog for every local autosave and structural checkpoint, with explicit restore and delete.",
  },
  {
    file: "status-popover.png",
    title: "Project status popover",
    alt: "The GridScalr project status popover with the last save and backup state, autosave interval, validation warnings, the recovery record and the backup, recovery, doctor and conflicted-copy actions.",
    description:
      "The saved/unsaved chip opens a live summary with backup, recovery, doctor and conflicted-copy actions.",
  },
  {
    file: "fields.png",
    title: "Custom fields",
    alt: "The GridScalr Custom fields dialog with measurement-scope Fire class and Condition fields, a typed value editor and a Fire data field set.",
    description:
      "Define typed property data once, then fill it in for each measurement from Properties.",
  },
  {
    file: "takeoff-settings-fields.png",
    title: "Takeoff settings — Fields",
    alt: "The GridScalr Takeoff settings Fields tab listing the measurement and space fields with their applies-to rules and the field sets, with the Manage fields action.",
    description:
      "Fields and field sets live in the Takeoff settings hub; the editor and its rules are the same one the inspector uses.",
  },
  {
    file: "fields-inspector.png",
    title: "Custom field values in Properties",
    alt: "The GridScalr Properties panel for a selected floor area with the Fields section showing a Fire class text value and a Condition choice, plus the field-set action.",
    description:
      "Fields are filled on the selected measurement with the control that matches the field type.",
  },
  {
    file: "spaces.png",
    title: "Space register",
    alt: "The GridScalr Spaces dialog with a building, a floor and two rooms, a measured area badge and a manual area badge.",
    description:
      "Buildings, floors, rooms and zones keep their area derived from the area measurements linked to them.",
  },
  {
    file: "takeoff-tab.png",
    title: "Takeoff tab",
    alt: "The GridScalr Takeoff tab with Rooms, Area, Walls and Doors cards, a takeoff table picker showing Room schedule, page and space filters, and a live table of rooms.",
    description:
      "Four live KPI cards and a takeoff table in the right dock, computed from the project data.",
  },
  {
    file: "takeoff-preview.png",
    title: "Takeoff preview without a table",
    alt: "The GridScalr Takeoff tab with the four KPI cards and the labelled Preview – cannot be placed state, offering Create takeoff table and Create takeoff table and place….",
    description:
      "Opening the tab writes nothing. The standard takeoff table exists only after the explicit create action.",
  },
  {
    file: "takeoff-standard-table.png",
    title: "Standard takeoff table",
    alt: "The GridScalr Takeoff tab showing the Standard takeoff table with Object, Count, Unit and Value columns and one row per item.",
    description:
      "The standard table is an ordinary takeoff table: one row per item, created in one undo step and editable in the builder.",
  },
  {
    file: "schedule-builder.png",
    title: "Takeoff table builder",
    alt: "The GridScalr takeoff table builder with a text-only Save in the dialog header, Duplicate and Delete in the More actions menu, plus name, measurement source, columns, grouping, sorting, totals, filters and a live preview beside the controls.",
    description:
      "Save is the only primary header action beside Close, with Duplicate and Delete behind the More actions menu, while the columns, grouping, sorting, filters and totals use the real takeoff table engine and the preview stays visible beside them.",
  },
  {
    file: "takeoff-settings-cards.png",
    title: "Takeoff settings — Cards",
    alt: "The GridScalr Takeoff settings Cards tab with the four cards, their visibility switches and the Fed by lists for Walls categories and Doors count types.",
    description: "A card reads the categories or count types ticked under Fed by, never a name.",
  },
  {
    file: "takeoff-settings-tables.png",
    title: "Takeoff settings — Tables",
    alt: "The GridScalr Takeoff settings Tables tab listing the saved takeoff tables with Edit, Duplicate and Delete, and the New takeoff table action.",
    description:
      "Saved takeoff tables are managed in the hub, which never creates a table by opening.",
  },
  {
    file: "placed-table.png",
    title: "Takeoff table placed on a drawing",
    alt: "A takeoff table placed on a calibrated floor plan and selected, with its row range, header and totals in the Properties panel.",
    description:
      "A placed table is a live drawing item: it moves, resizes, locks, hides and exports with the page.",
  },
  {
    file: "schedule-csv.png",
    title: "Takeoff table CSV import",
    alt: "The GridScalr Import takeoff table CSV dialog with a changed row, before and after values, unchanged rows and the apply action.",
    description:
      "A CSV from Excel is checked in a dry run before one confirmed import is applied as one undo step.",
  },
];
