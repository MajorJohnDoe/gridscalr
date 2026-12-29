# Användarguide för GridScalr

GridScalr är en lokal app för skrivbordet som mäter PDF- och TIF-ritningar och
gör om mätningarna till upphandlingsmängder. Allt körs på den här datorn.
Ritningar läses från disken och laddas aldrig upp.

Guiden följer det aktuella gränssnittet. För en utskrivbar kortkommandolista,
öppna **Hjälp → Kortkommandon** eller läs [shortcuts.md](shortcuts.md). För
uppgiftsinriktade genomgångar, öppna **Hjälp → Arbetsflöden** eller läs
[workflows.md](workflows.md).

## Snabbstart

1. Välj **Arkiv → Nytt projekt…** eller **Arkiv → Öppna ritning…**.
2. Välj en PDF- eller en skannad TIF-ritning, börja från en
   driftkortsmall för blad eller lägg till en tom A3/A2-sida.
3. Kalibrera sidan mot ett känt mått, eller ange den tryckta skalan.
4. Välj ett mätverktyg och rita på planen.
5. Granska mängderna och beställningen i **Mängdningsarbetsytan** (**Visa → Mängdningsarbetsyta**, `Ctrl+Alt+W`), till exempel i vyn **Beställning**.
6. Spara projektet med **Arkiv → Spara**.

Välkomstskärmen erbjuder också **Öppna ritning**, **Öppna projekt**,
**Nytt projekt…**, **Öppna demoprojekt**, **Återställningscenter** och upp till
tio senaste filer, plus en snabbstart i tre steg: öppna en ritning eller
demot, kalibrera sidan och mät och granska sedan mängderna. **Nytt projekt…**
öppnar samma källval som **Arkiv → Nytt projekt…**, inklusive starten
**Tomt projekt**.

**Öppna demoprojekt** laddar ett medföljande exempel med en ritning, tre
kalibrerade ritningsblad, ett fjärde driftkortsblad med schematiska symboler
och färdiga mätningar. Det innehåller också ett litet fastighetsexempel: en
byggnad med två rum, ett rum kopplat till en uppmätt area, ett fält för
brandklass med en fältuppsättning och ett mängdschema för väggar. GridScalr
kopierar demot till sin appdatamapp första gången, så du kan redigera,
kalibrera och spara det som vilket projekt som helst; de medföljande filerna
ändras aldrig. Ta bort mappen `demo` i appens datakatalog för att få en ny
kopia.

Demot kräver skrivbordsappen. Webbläsarens reservläge erbjuder bara öppna,
återställa och senaste filer.

## Gränssnittet

GridScalr har en kompakt layout med ritningen i fokus.

- **Titelraden** – appmärket, menyraden (Arkiv, Redigera, Visa, Inställningar,
  Hjälp), ångra/gör om, projektnamnet med ritningen och sidan, punkten för
  osparade ändringar och fönsterknapparna. På macOS sitter systemets
  trafikljusknappar till vänster i samma rad.
- **Verktygsfältet** – knappen **Verktygslådan** högst upp, sedan verktyg för
  markera, panorera, kalibrera, mätning, ritning och symboler, plus en knapp
  **Markeringar** längst ned. Ett vanligt
  klick på en familje- eller variantknapp öppnar dess utrullningsmeny och
  aktiverar också verktyget, så den tidigare vägen med ett klick fortfarande
  fungerar; långtryck eller högerklick öppnar samma utrullningsmeny för
  pekskärm, penna och upptäckbarhet. Chevronen högst upp expanderar fältet
  till två verktygskolumner; det bredare läget kommer ihåg med
  panelutformningen och återställs från **Inställningar → Arbetsyta**.
- **Kontextraden** – det aktiva verktyget, en kompakt sammanfattning av den
  aktuella inställningen för mätverktyg, verktygsspecifika alternativ och
  ritningens mållager. Mätningsammanfattningen öppnar den utfällbara mätpanelen, som
  innehåller kategori, rum, typ, delar, arealäge och mållager. Med
  symbolverktyget visar kontextraden den valda symbolen, dess kategori och
  nästa inspektionsstatus.
- **Vänsterpanelen** – Sidor och Lager. Sidkort kan byta namn, få en
  byggnads-/våningsplats, infogas, dupliceras, dras för att ändra ordning och
  tas bort, en statusfilterrad avgränsar listan till problematiska blad, och
  en PDF eller TIF som släpps på korten lägger till sina sidor. Fliken Lager
  visar den öppna sidans lager i separata avsnitt för ritning och mätning,
  med ett sökfält och kontroller för att expandera/fälla ihop allt. Den
  öppnas på Sidor, och valet av ett mät- eller ritverktyg växlar den till
  Lager så att mållagret syns. Symbolverktyget byter panelen till
  symbolbiblioteket; valet av Sidor eller Lager återgår till listorna.
  Markera och Panorera lämnar den aktuella fliken i fred. Fäll ihop den med
  chevronen i panelhuvudet, `Ctrl/Cmd+\`, eller **Visa → Sidopanel**.
- **Arbetsytan** – ritningen, markeringarna, markeringshandtagen och
  inline-redigerarna.
- **Markeringslistan** – en valfri dockad tabell under arbetsytan för varje
  mätning, ritning och symbol, med konfigurerbara kolumner, sparade vyer,
  gruppering, filter, inline-namngivning, lagerbyten, synlighet, låsning,
  symbolstatus och CSV-export. Om du markerar en rad zoomar den till den
  markeringen, begränsat till fyra gånger Anpassa till sida så att en liten
  symbol behåller sitt ritningssammanhang.
- **Egenskaper** – det aktiva lagret och det markerade objektet, med flikarna
  **Egenskaper**, **Mängdning** och **Projektinställningar** i huvudet. Fäll
  ihop den med huvuchevronen, `Ctrl/Cmd+Shift+\`, eller **Visa → Egenskaper**;
  en flik i högra kanten öppnar den igen.
- **Mängdningsdockan** – **Visa → Mängdning** (`Ctrl+Alt+S`) växlar en kompakt
  skrivskyddad flik i högerdockan. Den visar nyckeltalen, en väljare för sparade
  mängdscheman och en kort förhandsvisning av det valda schemat (de första
  raderna, med en not när fler finns), plus **Öppna arbetsyta** och kugghjulet
  för Definitioner. Skapa, redigera, placera, exportera och filtrera i den
  helskärmsstora **Mängdningsarbetsytan** (**Visa → Mängdningsarbetsyta**,
  `Ctrl+Alt+W`). Se [Mängdningsarbetsyta](#mängdningsarbetsyta) och
  [Mängdning och mängdscheman](#mängdning-och-mängdscheman).
- **Statusraden** – den klickbara sidans skala, projektstatuschippen som
  öppnar sammanfattningen för spara, säkerhetskopiering, autosparning,
  validering och återställning, markörpositionen med dess enhet,
  varningar om källritningar, zoomkontroller, sidnavigering och det aktiva
  lagret.

Panelerna kommer ihåg sin bredd, höjd och ihopfällda tillstånd mellan
sessionerna. Fönstret kommer ihåg sin storlek, position och maximerade
tillstånd per användarkonto och återställer dem när det befinner sig på en
känd skärm.

På en pekskärm eller en bärbar dator med pekplatta, använd **två fingrar**
för att panorera och nyp för att zooma runt punkten mellan dem, över antingen
den primära arbetsytan eller referenspanelen. `Ctrl`/`Cmd` + mushjul zoomar
också. När en tvåfingersgest startar avbryts ett påbörjat
beröringsutkast; lyft alla fingrar innan du ritar igen. Medan en penna är
aktiv, eller strax efter att den har använts, behandlas beröring som
handflatsinmatning och ritar inte. Långtryck på ett objekt med
markeringsverktyget för att öppna samma kontextmeny som ett högerklick.

## Dialoger och fönster

Varje dialog med en stängknapp (X) beter sig som ett vanligt
skrivbordsfönster, så du kan läsa och ändra ritningen medan den är öppen.

- Dra dialogens huvud för att flytta den ur vägen. Fönstret stannar inom
  viewporten, och dess stängknapp, huvudkontroller och fält förblir
  klickbara. Fönstrets position kommer inte ihåg mellan sessionerna.
- Ingenting tonas ned och ritningen förblir interaktiv: panorera, zooma,
  markera och mät bakom dialogen. Dialogen blockerar aldrig klick utanför
  sin egen rektangel.
- Stäng den med X, dess åtgärd **Avbryt**/**Stäng** eller `Escape`. Ett klick
  på ritningen stänger den inte, så inskrivna inställningar går inte förlorade
  av misstag.
- `Escape` stänger dialogen som har fokus, eller den översta dialogen när
  fokus ligger på ritningen. När en meny eller verktygsutrullning är öppen
  stänger `Escape` den först.
- Fokus börjar i dialogen och återgår till kontrollen som öppnade den när
  den stängs. `Tab` kan lämna dialogen och komma tillbaka; fönstret låser
  inte tangentbordet.
- Verktygs- och vykortkommandon fungerar igen så snart du klickar på
  ritningen. Medan fokus ligger inuti en dialog stannar tangenterna i
  dialogen, så att skriva ett rumsnamn aldrig triggar ett verktyg.
- Om du öppnar en dialog från en annan dialog staplas den ovanpå. Om du
  stänger den återgår du till fönstret under och ytan som öppnade den målar om
  sig på plats; **Mängdningsarbetsytan** står kvar i samma vy medan
  fältredigeraren, mängdschemabyggaren eller en annan nästlad redigerare är
  öppen. Arbetsytan själv är ett helfönsterläge, inte en dialog.
- En bekräftelse som tar bort eller ersätter något namnger sitt objekt. Om
  det objektet ändrades eller försvann medan fönstret var öppet förklarar
  **Bekräfta** varför och gör ingenting, så ett ändrat urval eller en ändrad
  sida kan inte tillämpa åtgärden på något annat.

Bildvisaren i **Hjälp** är det enda undantaget: den öppnas i helskärm över
guiden så att en skärmbild kan läsas i den storleken, och stängs med
`Escape`, dess stängknapp eller ett klick utanför bilden. Den innehåller
inga inställningar, så ingenting inskrivet kan gå förlorat bakom den.

## Arbetsytslistor

Listorna **Sidor**, **Lager** och **Markeringar** delar en gemensam
interaktionsmodell, så samma vanor fungerar i alla tre.

- `Tab` fokuserar en rad, sedan flyttar `ArrowUp` / `ArrowDown`, `Home` och
  `End` genom den. Vanlig `Left` / `Right` fäller ihop eller expanderar
  den fokuserade trädraden. Lagerpanelen exponerar varje avsnitt som ett
  ARIA-träd: en rad annonserar sin nivå, expanderade tillstånd och position
  bland sina syskon, och dess objektgrupp tillhör det trädobjektet. Trädet
  självt har ett tabulärt stopp i taget och piltangenterna flyttar det med
  fokus; radens egna kontroller (expandering, färg, öga, lås och meny)
  förblir separata `Tab`-stopp så att var och en kan nås direkt.
- Klick markerar en rad, `Ctrl`/`Cmd` + klick lägger till eller tar bort en,
  och `Shift` + klick markerar intervallet från ankaret. I sidpanelen
  förblir markeringen inuti det monterade fönstret: om du flyttar intervallet
  eller ändrar ett filter tappas kort som inte längre finns på skärmen, så
  en bulkåtgärd namnger aldrig en markerad sida som inte var på skärmen.
- `Shift+F10` eller menyatangenten öppnar radmenyn och återför fokus till
  raden när den stängs. `F2` byter namn där listan stöder inline-namngivning.
- Sidor och Lager är användarordnade. Dra en markerad rad i dess
  grepp-handtag och en släpplinje visar var den landar, eller använd
  `Alt` + pilarna. Medan en rad hålls följer linjen pekaren vid exakt den
  position som raden ska ta, och varje rad som kommer att flyttas tonas ned
  och ringas in som hållen. Linjen målas ovanför panelerna, så en scroll kan
  aldrig dölja den. Varje flyttning annonseras till skärmläsare och är ett
  ångrasteg.
- Ett filter – lagersökningen, sidstatusfiltret eller ett
  markeringskolumnfilter – avgränsar bara vad som visas; det ändrar aldrig
  den sparade ordningen.

Markeringstabellen är sorterad och grupperad snarare än användarordnad, så
den följer fokus-, urvals-, filter- och ihopfällningskonventionerna men har
inget draghandtag eller någon släpplinje. Den fullständiga tangentlistan
finns i **Hjälp → Kortkommandon**.

## Öppna sidor

Raden **Öppna** mellan titelraden och ritningen behåller de sidor du har
besökt under sessionen.

- Klicka på ett sidkort, en markeringsrad, ett sökresultat eller använd
  sidnavigeringen. Sidan öppnas i en **förhandsvisnings**flik, markerad med
  en nålikon och ett kursivt namn. Om du öppnar en annan sida ersätts
  förhandsvisningsfliken, så en snabb titt fyller inte raden.
- Dubbelklicka på kroppen på ett sidkort, eller välj **Fäst som flik** från
  sidkortsmenyn, för att behålla en sida öppen. Fästa flikar stannar tills
  du stänger dem. Om du dubbelklickar på sidnamnet byter det fortfarande
  namn på sidan.
- Om du byter namn på en sida uppdateras dess fliketikett. Om du ändrar
  sidornas ordning ändras deras visningsnummer men flikarna ändras aldrig,
  de stannar i den ordning du öppnade dem. Dra en flik i sidled för att
  ändra ordning på sessionsflikarna; det ändrar bara flikordningen, aldrig
  sidordningen eller projektfilen. Ett långt tryck startar samma dragning
  med ett finger. Radens `»`-lista når fortfarande varje flik när
  fingerscroll inte finns.
- Dra ett sidkort från sidpanelen till raden **Öppna** för att fästa den
  sidan som en flik. Ett vanligt klick öppnar fortfarande sidan som
  förhandsvisning, och en dragning som stannar inuti sidpanelen fäster
  aldrig. Raden markeras medan kortet är över den, och den släppta sidan
  blir den aktiva fliken.
- Om du tar bort en sida tas dess flik bort. Om du importerar sidor eller
  ersätter en källa behålls flikarna för sidor som fortfarande finns och
  bara flikarna vars sida är borta tappas.
- Högerklicka på en flik, eller tryck `Shift+F10` eller menyatangenten på
  en fokuserad flik, för **Fäst flik**, **Flytta vänster**, **Flytta
  höger**, **Stäng flik** och **Stäng andra flikar**. **Flytta vänster** och
  **Flytta höger** är tangentbordsvägen för dragomordningen, och fokus
  stannar på den flyttade fliken. Sidkortsmenyn erbjuder också **Fäst som
  flik**. En åtgärd som inte skulle ändra någonting är inaktiverad. En fäst
  flik förblir fäst tills du stänger den; inget kommando demoterar den
  tillbaka till förhandsvisningsfliken.
- Om du stänger en flik tas aldrig sidan bort. Den sista fliken kan inte
  stängas. Om du stänger den aktiva fliken öppnas den närmaste kvarvarande
  fliken; utan några flikar kvar öppnas den närmaste sidan som
  förhandsvisning. `»`-knappen listar varje öppen flik.
- Fliklistan är ett enda tabbstopp. Använd `←` och `→` för att flytta
  fokus mellan flikar, `Enter` eller `Space` för att aktivera den fokuserade
  fliken, och `Delete` eller `Backspace` för att stänga den när fler än en
  flik är öppen. Fokus förblir synligt på den fokuserade fliken.
- Låt pekaren vila på en flik i cirka 300 ms för att se en liten
  sidminiatur. Den läses från samma lazily renderade förhandsvisningscache
  som sidpanelen, en sida i taget, och försvinner när pekaren lämnar. Det
  finns ingen miniatur medan en flik dras, medan flikmenyn är öppen eller
  med en beröringsliknande grov pekare; flikens namn förblir dess tillgängliga
  etikett.
- `Ctrl+Tab` växlar till nästa öppna flik och `Ctrl+Shift+Tab` till den
  föregående, med omslag i båda ändarna. Med bara en flik ändras sidan inte.
  `»`-listan och flikmenyn förblir de klickbara alternativen.
- Ett mushjul över raden scrollar flikarna i sidled; ett horisontellt hjul
  eller `Shift`+hjul scrollar direkt. Hjulet zoomar eller panorera aldrig
  ritningen, flyttar inte fokus, och den aktiva fliken scrollas tillbaka
  i vy när den ändras.
- Raden är sessionstillstånd. Flikar sparas inte i `.gridscalr`-filen och
  går förlorade när du stänger projektet eller startar om GridScalr. Ett
  projekt utan sidor döljer raden.

## Referensvy

**Visa → Referensvy (samma sida)** (`Ctrl/Cmd+Shift+2`) öppnar en andra,
skrivskyddad arbetsyta bredvid den huvudsakliga. Dess verktygsfält väljer
källan:

- **Samma sida** speglar den aktuella sidan som standard. Panorering och
  zoom förblir synkroniserade, och referensen följer den primära sidan tills
  du väljer en annan sida i referensraden. Raden visar en kort hint som
  förklarar att detta inte är en andra ritning.
- **Revidering** jämför ett sparat `.gridscalr`-projekt. Välj
  **Arkiv → Jämför → Jämför med revidering…**, använd **Öppna…** i panelen,
  eller välj **Revidering** och välj filen.
- **Ritning** jämför en rå PDF-ritning. Välj
  **Arkiv → Jämför → Jämför med ritning…**, använd **Öppna…**, eller välj
  **Ritning** och välj PDF:en.

Raden namnger också den inlästa referensen och visar dess sidantal.
**Öppna…** ersätter referensen för den aktuella källan, och stängknappen
återställer den primära arbetsytan. Dra avskiljaren för att ändra hur mycket
utrymme varje panel får, och använd mushjulet eller en pekplattas nypgest
över endera panelen för att zooma.

Referensraden har sina egna sidkontroller: **‹** och **›**, ett sidnummer
och **Följ primär**. Om du ändrar referenssidan flyttas aldrig den primära
arbetsytan, så du kan behålla ett detaljblad bredvid bladet du mäter. Om du
väljer en sida stängs **Följ primär** av; tryck på den igen för att återföra
referenspanelen till den primära sidan. Zoom och panorering förblir länkade
i båda lägena, och byte av källa återställer referenspanelen till den
primära sidan.

Referenspanelen är endast för jämförelse: markering, redigering, lager och
ångra tillhör den primära arbetsytan. Om du stänger panelen ändras inte
ritningen, projektet eller ångrahistoriken, och referenstillståndet lagras
inte i projektfilen.

## Jämför en revidering eller ritning

En revideringsreferens öppnar en jämförelsepanel bredvid arbetsytan:

- **Sida vid sida** visar den aktuella och referenssidan bredvid varandra
  med samma panorering och zoom. Sidorna följer den primära sidan tills du
  väljer en referenssida med sidkontrollerna.
- **Överlagring** staplar referensen över den aktuella ritningen. Använd
  **Opacitet** för att göra referensen ljusare eller tyngre; vita sidytor är
  transparenta i det här läget.
- **Ändrad**, **Tillagd** och **Borttagen** räknar skillnaderna. Listan kan
  filtreras till endast ändringar, en status eller varje objekt, inklusive
  oförändrade objekt.
- Klicka på en rad för att hoppa till den sidan och det objektet. Ett
  ändrat objekt flyttar den primära arbetsytan; ett tillagt eller borttaget
  objekt flyttar referenspanelen till dess sida utan att ändra den
  redigerbara projektsidan.
- Varningar påpekar olika sidantal, ritningsnamn och sidskalor.

Jämförelsen jämför mätningar, ritningar, symboler och deras egenskaper. De
visuella sidorna visar källritningarna; tabellen **Skillnader** listar
markeringsändringarna. Det är inte en semantisk diff av PDF:ens råa
vektoroperatorer. Redigeringar som görs medan du jämför uppdaterar listan
efter en kort paus, och **Uppdatera** tvingar den omedelbart.

En **Ritning**-referens är en rå PDF, så den har ingen markeringslista.
Panelen visar ändå ritningsnamnet och sidantalet, behåller **Sida vid sida**,
**Överlagring** och **Opacitet**, och förklarar att ingen
markeringsjämförelse finns. **Exportera PDF** skriver
`<projekt>-comparison.pdf` med en sammanfattning och bilder sida för sida.
För en revidering inkluderar den också varningar och skillnadstabellen.
Exporten vägrar skriva över någon källritning. Stäng jämförelsen med
**Stäng jämförelse**; referenspanelen återgår till layouten med samma sida
om den var öppen innan.

Använd ihopfällningschevronen i panelhuvudet för att dölja
jämförelsepanelen medan du arbetar med ritningen. En flik **Jämför** i
arbetsytans högra kant tar tillbaka den; om du stänger referenspanelen tas
fliken bort.

## Sök text

**Visa → Sök text…** (`Ctrl/Cmd+Shift+F`) söker över varje sida. Digitala
PDF:er använder sitt PDF-textlager. För skannade TIF-sidor och PDF-sidor med
endast bild, välj **OCR-skanna** i sökpanelen för att köra lokal OCR med
medföljande engelska och svenska modeller. Skriv ett rumsnamn, en
utrustningsbeteckning, ett bladnummer eller en fras; resultaten visar sidan
och ett utdrag. Välj ett resultat för att hoppa till sidan och markera den
matchande texten på ritningen. Använd `↑` / `↓` och `Enter` för att röra dig
genom resultaten utan att lämna panelen.

OCR är en avsiktlig åtgärd eftersom den tar tid. De resulterande orden,
avgränsningsrutorna, motorn och källans kontrollsumma lagras i projektfilen,
så att öppnande av projektet igen inte OCR:ar samma sida igen. PDF-textindexet
i sig byggs i minnet och kasseras när projektet stängs. Sök och OCR körs helt
på datorn; ingenting laddas upp. OCR-kvaliteten beror på skanningens
upplösning och kontrast, och endast de medföljande engelska och svenska
modellerna finns tillgängliga.

## Öppna ritningar och projekt

### Nytt projekt

**Arkiv → Nytt projekt…** frågar vad projektet ska börja med: en
PDF/TIF-ritning, en sida skapad från en markering av en ritning, ett
driftkortsblad eller en tom sida. För ett blad, välj en mall, papper (A3 eller
A2) och ett projektnamn. För en tom sida, välj endast papper och ett
projektnamn. Den första sidan läggs till omedelbart; ett blad kommer med sitt
titelblock redo att fyllas i. Om det aktuella projektet har osparade ändringar
frågar GridScalr innan de kastas.

### Driftkortsblad

Ett driftkortsblad är en sida som skapats från en inbyggd mall i stället för
en PDF. Det har ett titelblock och en revideringstabell på varje blad.

- **Lägg till ett blad:** öppna sidpanelens meny eller kontextmenyn för det
  tomma området, välj **Lägg till sidor…**, sedan **Driftkortsblad**, en
  mall, papper och ett bladnamn. Bladen läggs till i slutet, som importerade
  sidor.
- **Fyll i fält:** dubbelklicka på en cell, eller välj **Redigera
  bladfält…** från sidkortsmenyn. Formuläret redigerar varje fält på bladet.
  Tabellceller kan också fyllas direkt på arbetsytan.
- **Fält med flera rader:** projektnamn, logotyp och den breda
  system-/utrustningscellen accepterar upp till tre rader; värden i
  titelblocket accepterar två. Tryck `Enter` för en ny rad inuti en cell med
  flera rader, eller `Ctrl/Cmd+Enter` för att bekräfta. Långa rader bryts i
  cellen.
- **Datasammanfattning:** välj mallen **Datasammanfattning** för ett blad
  med en tabell. Tabellen har fasta kolumnrubriker och 9 mm-rader; antalet
  rader beror på pappret (cirka 23 på A3, fler på A2). Fyll i cellerna i
  formuläret eller dubbelklicka på dem. Behöver du fler rader? Skapa ett
  till datasammanfattningsblad och fortsätt där.
- **Sidnummer:** fältet **Sida** är fri text. Det är förifyllt med bladets
  ordningstal och uppdateras aldrig automatiskt.
- **Export:** fält ritas in i PDF:en även när varje lager är dolt. Den
  exporterade texten är sökbar. Om du döljer lager döljs aldrig titelblocket
  eller tabellen.
- **Inte i skala:** mallblad visar **Blad · inte i skala** i statusraden och
  behöver ingen kalibrering.
- **Papper:** välj A3 eller A2 när bladet skapas, eller ändra det under
  **Redigera bladfält → Papper**. Titelblocket behåller sin fysiska storlek;
  ritningsområdet växer på A2 och datatabellen får fler rader.
  Fältvärden behålls, inklusive tabellceller i rader som för närvarande är
  dolda på ett mindre blad.

![Ett A3-driftkortsblad med schematiska symboler, ritlager och det ifyllda titelblocket](screenshots/operation-card.png)

### Tomma sidor

En tom sida är en A3- eller A2-sida utan ritningsram, titelblock,
revideringstabell eller bladfält. Välj den när du behöver fri yta för
anteckningar, skisser, symboler eller bilder i stället för en
driftkortslayout.

- **Lägg till en tom sida:** öppna sidpanelens meny eller kontextmenyn för
  det tomma området, välj **Lägg till sidor…**, sedan **Tom sida**, papper
  och ett sidnamn. Den läggs till i slutet som varje annan sida.
- **Inga bladfält:** sidkortsmenyn erbjuder inte **Redigera bladfält…**,
  eftersom det inte finns några fält att fylla i. Använd textrutor och
  ritverktygen direkt på sidan.
- **Papper:** A3 och A2 väljs när sidan skapas. Den tomma sidan är en mallsida, så den visar **Blad · inte i skala** i statusraden.

### Skapa från markering

Både **Arkiv → Nytt projekt…** och **Lägg till sidor…** erbjuder **Skapa från markering**. Den markerar ett rektangulärt område på en befintlig ritning och placerar det på en ny A4-, A3- eller A2-sida i stående eller liggande format.

- **Lägg till i öppet projekt:** välj **Lägg till sidor… → Skapa från markering**. Markeringsvyn visar aktuell sida först; när projektet har flera källsidor väljer du en annan under **Källsida**. Saknar projektet sidor väljer du först en PDF eller TIF.
- **Starta nytt projekt:** välj **Arkiv → Nytt projekt… → Skapa från markering**, välj en PDF eller TIF och markera området. När du bekräftar skapas ett projekt vars första sida är markeringen; hela källbladet läggs inte till.
- **Markera området:** dra ramen för att flytta den, dra ett hörnhandtag för att ändra storlek med papperets proportioner låsta, eller panorera, zooma och anpassa ritningen. Fokusera ramen eller ett hörnhandtag och använd piltangenterna för exakt förflyttning; håll `Shift` för större steg. Dra bakgrunden, använd mushjulet eller nyp för att zooma, eller håll `Space` medan du drar för att panorera. Området hålls alltid inom källsidan och området utanför dämpas.
- **Papper:** välj A4, A3 eller A2 och stående eller liggande. Standardorienteringen följer källsidan.
- **Skala:** när källsidan är kalibrerad får den nya sidan automatiskt motsvarande skala och markeringsvyn visar den resulterande skalan. En okalibrerad källa förblir **Ej i skala tills du kalibrerar den nya sidan**. Ett nytt projekt startat från en PDF eller TIF saknar lagrad kalibrering, så dess markering börjar utan skala.
- **Vad som skapas:** den nya sidan är en vanlig projektsida med en vektor-PDF av markeringen som behåller den ursprungliga texten, så verktyg, etiketter, lager, rum, spara/öppna igen, export och paket fungerar som för vilken sida som helst. En TIF-källa omvandlas först till sin befintliga härledda PDF. Originalfilen PDF eller TIF ändras aldrig. På skrivbordet skriver en sparning av projektet markerings-PDF:en till en hanterad kopia i `<projekt>.drawings/`; tills dess (ospordat projekt, återställningsögonblick, webbläsarfall eller en kopia) färdas dess byte i projektets inbäddade markeringsfält så att återöppning förblir förlustfri. **Spara en kopia…** och konfliktkopior skriver väntande markeringar till kopians egen drawings-mapp. Polygon- eller frihandsmarkeringar, krypterade PDF:er och redigering av markeringen efter skapandet stöds inte.

### Öppna en ritning

**Arkiv → Öppna ritning…** (`Ctrl/Cmd+O`) öppnar en PDF eller TIF. Utan ett
öppet projekt skapar detta ett nytt projekt. Du kan också högerklicka på en
tom plats i **Sidor**-panelen och välja **Lägg till sidor…**.

En PDF eller TIF med flera blad öppnar en sidväljare med en förhandsvisning
av varje sida innan något importeras. Avmarkera de sidor du inte behöver,
eller använd **Markera alla** / **Avmarkera alla**, och välj sedan **Skapa
projekt** eller **Lägg till sidor**. Filer med en sida hoppar över väljaren.

Med ett redan öppet projekt **läggs de valda sidorna till efter de befintliga
sidorna**. Väljaren visar var de kommer att hamna. Nya blad ändrar aldrig
befintliga sidnummer om du inte ändrar ordning på eller tar bort en sida.

### Ritningskällor och hanterade kopior

En PDF-ritning lagras på ett av två sätt:

- **Referens** – GridScalr läser originalfilen via sökväg och kontrollerar
  dess SHA-256. Detta är standarden för en vanlig lokal fil.
- **Hanterad kopia** – GridScalr kopierar PDF:en till `<projekt>.drawings/`
  bredvid projektfilen och länkar den relativt. Originalet ändras aldrig.
  Detta skyddar arbetsritningen när källan ligger i en delad eller
  molnsynkroniserad mapp och kan ändras eller flyttas.

När du öppnar en ritning från en UNC-nätverkssökväg eller en mapp som ser ut
som OneDrive, Dropbox, Google Drive, iCloud, Box, SharePoint, Nextcloud,
ownCloud, Seafile, pCloud, MEGA, Yandex Disk eller Nutstore rekommenderar
GridScalr **Kopiera ritning till projektet** och förklarar varför. Välj
**Avbryt** för att behålla en vanlig referens; rekommendationen är aldrig
automatisk.

En hanterad kopia behöver ett sparat projekt. Om projektet är nytt och
osparat ber GridScalr dig spara det först, kopierar sedan ritningen och
sparar den hanterade länken. Den faller aldrig tillbaka på att bädda in en
PDF i projekt-JSON:en.

Använd högerklicksmenyn på ett sidkort för ritningsåtgärderna. En PDF-källa
erbjuder den fulla uppsättningen; en TIF-källa behåller sin härledda PDF i
den återuppbyggbara cachen bredvid projektet, så den erbjuder endast
**Byt källa…**.

- **Använd hanterad kopia** – kopiera denna referens-PDF till projektet och
  växla dokumentet till hanterat läge. Proveniens behålls som originalsökväg
  och kontrollsumma. En ritning över källgränsen på 1 GiB vägras innan något
  kopieras, med ett lokaliserat meddelande.
- **Koppla loss från källan** – behåll den hanterade kopian men rensa dess
  länk till originalsökvägen.
- **Läs om källa** – läs om den aktuella filen och uppdatera kontrollsumman.
  Den vägrar ett ändrat sidantal och pekar på **Byt källa…**.
- **Använd aktuell källa** – godkänn den aktuella kontrollsumman på disken
  utan att rita om arbetsritningen.
- **Länka om källa…** – hitta en flyttad referensfil. GridScalr verifierar
  sidantalet, varnar vid en kontrollsummeavvikelse och söker i projektmappen
  och dess ritningsmapp efter kontrollsumma innan du ombeds välja en fil.
- **Byt källa…** – mappa en ny revidering av en PDF eller TIF när sidor har
  lagts till, tagits bort eller flyttats. En TIF-ersättning omvandlar den
  nya skanningen till dess härledda PDF och jämför den råa TIF-kontrollsumman,
  så att sidorna behåller sin identitet. När den ersatta PDF:en är en
  hanterad kopia kopierar GridScalr också den nya revideringen till
  projektmappen, så dokumentet förblir en hanterad kopia och dess proveniens
  pekar på det nya valet. Den föregående kopian lämnas kvar på disk och
  visas under oanvända hanterade kopior i projektdiagnostiken tills du tar bort
  den.

**Arkiv → Importera → Konsolidera ritningar…** kopierar varje kvarvarande
refererad PDF till projektmappen, kontrollerar varje kontrollsumma, skriver
om sökvägarna och rapporterar hur många ritningar som kopierades. Det är en
explicit åtgärd med en återställningskontrollpunkt; original lämnas orörda.
Om någon källa har ändrats eller saknas ändras inte projektet.

Medan ett projekt är öppet erbjuder en banner för ändrad källa eller saknad
källa **Läs om**, **Använd aktuell**, **Länka om** och **Kopiera till
projektet**. Ingenting godkänns automatiskt. En ändring av sidantalet gissas
aldrig; använd **Byt källa…** för att mappa sidorna.

Ett projekt kan referera till en ritning utanför sin egen mapp, till exempel
ett delat planbibliotek. Om du öppnar ett sådant projekt visas en avvisbar
varning som namnger ritningarna och erbjuder **Kopiera till projektet**
eller **Länka om**. GridScalr blockerar aldrig en legitim referens, men
behandla en projektfil som indata: den kan peka på vilken PDF som helst som
du har rätt att läsa, så öppna endast projekt från en källa du litar på.
Varningen visas också i **Arkiv → Underhåll → Projektdiagnostik…**.

GridScalr skriver aldrig till en refererad ritning, till originalsökvägen som
registrerats bakom en hanterad kopia, eller någonstans inuti mappen
`<projekt>.drawings/`. En sparning eller export som löses där, via en
symbolisk länk eller en alternativ stavning, vägras.

### Öppna ett projekt

**Arkiv → Öppna projekt…** (`Ctrl/Cmd+Shift+O`) öppnar en `.gridscalr`-fil.
Käll-PDF:er refereras via sökväg och SHA-256, eller via en relativ sökväg för
hanterad kopia; om en PDF har flyttats ber GridScalr dig hitta eller länka om
den. En projektfil över 256 MB vägras med ett tydligt meddelande i stället för
att läsas in, och det öppna projektet lämnas orört.

### Öppna från Explorer eller Finder

När GridScalr installeras registreras `.gridscalr` som en projektfiltyp, så
att dubbelklick på ett projekt öppnar det i GridScalr. Om GridScalr redan
körs kommer det befintliga fönstret fram och öppnar projektet där i stället
för att starta en andra kopia.

Samma startargument accepterar en PDF- eller TIF-ritning: utan ett öppet
projekt startar det ett nytt projekt, och med ett öppet projekt öppnar det
sidväljaren och lägger till de valda sidorna, exakt som **Arkiv → Öppna
ritning…**. GridScalr behåller ett projekt per fönster, så endast den första
filen i en start med flera filer öppnas.

Den portabla körbara filen och AppImage registrerar inga filtyper. Använd
installationsprogrammet (`.msi`, NSIS-installation, `.deb` eller `.dmg`),
eller öppna filen inifrån GridScalr. GridScalr gör inte anspråk på `.pdf`,
så ett dubbelklick på en PDF öppnar den bara här efter **Öppna med…**.

### Senaste filer

**Arkiv → Öppna senaste** listar de tio senaste projekten och ritningarna.
Välkomstskärmen visar samma lista och markerar poster vars fil saknas. Ta
bort enskilda poster eller rensa hela listan under **Inställningar →
Inställningar… → Data**. Senaste filer kräver skrivbordsappen;
webbläsarförhandsvisningen kan inte öppna lokala sökvägar igen.

### TIF-ritningar

Skannade ritningar i **TIF/TIFF** importeras som riktiga sidor med sin egen
pappersstorlek och skala. Formatet upptäcks från filinnehållet, inte från
filändelsen.

- 1-bitars CCITT grupp 3- eller grupp 4-skanningar bäddas in förlustfritt,
  utan omkodning.
- JPEG-in-TIFF-skanningar (kompression 7 i ny stil och kompression 6 i
  gammal stil med en komplett JPEG-ström) bäddas in med sina ursprungliga
  JPEG-data, omkodas aldrig. En delad **JPEGTables**-uppsättning fogas först
  till varje strip. Gråskala-, YCbCr-, RGB- och CMYK-JPEG-skanningar
  accepteras; en CMYK-ström behåller sample-konventionen som registrerats av
  dess Adobe-markör, och YCCK avvisas i stället för att gissas.
- Gråskala- och RGB(A)-skanningar med striped eller tiled layout utan
  kompression, med PackBits-, LZW- eller Deflate-kompression avkodas och
  bäddas in som en PDF-bild, inklusive den horisontella prediktorn vid 8 och
  16 bitar. 1, 2, 4, 8 och 16 bitar per sample accepteras; 16-bitars samples
  reduceras till 8 bitar och RGBA-transparens plattas ut över vit. En tiled
  skanning sätts ihop ruta för ruta i rätt ordning, inklusive beskurna
  kantrutor, så sidans mått och pixlar matchar källan.
- Sidans storlek kommer från skanningens DPI-taggar. DPI ger
  pappersstorleken, inte ritningsskalan, så kalibrera mot ett känt mått som
  vanligt. Om skanningen saknar upplösningstaggar antas 300 DPI och en
  varning visas.
- TIFF:er med flera sidor blir flera sidor. Förhandsbilder med reducerad
  upplösning hoppas över. Orienteringstaggarna 1, 3, 6 och 8 respekteras.
- Den omvandlade PDF:en är en återuppbyggbar cache i mappen
  `<projekt>.derived/` bredvid projektfilen, så `.gridscalr`-filen förblir
  liten och varje sparning, autosparning och ångrakoppling slutar bära med
  skanningen. Cachen namnges efter skanningens kontrollsumma,
  omvandlarversionen och sidantalet. Behåll mappen bredvid projektet när du
  flyttar det; om cachen saknas och originalskanningen fortfarande finns där
  projektet förväntar sig den, bygger GridScalr om sidan tyst. Om båda är
  borta namnger en dialog sidan och erbjuder **Hitta skanningen…**: välj
  original-TIF:en och sidan byggs om. En skanning som inte matchar
  projektets kontrollsumma vägras, eftersom en annan revidering skulle
  ändra vad projektet mäter.
- En färgcache är stor på disk även om den lämnade projektfilen: en uppmätt
  A2-uppsättning med sex blad tog 59 MB i `<projekt>.derived/` och endast
  10 kB projekt-JSON. GridScalr varnar en gång när den härledda cachen för
  ett projekt når 160 MB, eller när projektfilen plus dess cache närmar sig
  projektgränsen på 256 MB. Varningen blockerar aldrig en sparning. Dela en
  stor färguppsättning i ett projekt per byggnad eller våning. En 1-bitars
  CCITT- eller JPEG-in-TIFF-skanning förblir ungefär lika liten som sin
  källfil, så den stannar inuti projektfilen och får ingen cachepost.
- Gränser: 400 megapixlar per sida, 200 MB per fil, 256 MB avkodade
  färgdata per sida och 65 536 rutor per sida. Palettfärg, JPEG 2000,
  tiled JPEG- och tiled CCITT-skanningar, JPEG i gammal stil per strip utan
  en komplett ström, horisontell differensiering på 1-, 2- eller
  4-bitars samples, YCCK-färg, planara kanaler, signerade eller
  flyttals-samples och överdimensionerade rutnät avvisas med ett meddelande
  som namnger orsaken.

### Sidminiaturer

Fliken **Sidor** visar en förhandsvisning av varje blad tillsammans med dess
sidnummer, pappersstorlek, statusmärken och objektsantal. Förhandsbilder
följer bladets sidförhållande, trimmar uppenbara vita sidkanter och visar
källritningen, inte dina markeringar. När ett projekt använder mer än en
källritning namnger varje kort också sin källa med en filikon.
Högerklicka på fliken **Sidor** för visningsalternativen: **Gruppera per
källa**, **Visa källrad på korten** och **Visa sidnummer på miniaturer**.

### Sidstatusmärken och filter

Varje sidkort bär kompakta märken så att ett problem syns utan att bladet
öppnas:

- **Källa ändrad** – ritningsfilen på disk matchar inte längre kontrollsumman
  som lagrats i projektet. Den visas efter att appen kontrollerat källfilerna,
  vilket sker vid öppning, vid fönsterfokus och var 30:e sekund, och
  försvinner efter **Läs om källa** eller **Använd aktuell källa**. Tills en
  kontroll har körts påstår ingen sida att dess källa har ändrats.
- **Ersatt källa** – sidan tillhör fortfarande den gamla ritningen efter
  **Byt källa…** eftersom den inte mappades till en sida i den nya filen.
- **OCR saknas** – en skannad TIF-sida utan ännu lagrad OCR-text.
  **OCR inaktuell** – ett lagrat OCR-resultat som gjordes från en annan
  källrevidering, till exempel efter byte av källritningen. Kör **Sök**
  (`Ctrl/Cmd+F`) och dess OCR-åtgärd för att lägga till eller uppdatera
  texten.
- **Skalan låst**, **Kalibrerad**, **Tom**, **Mall** och objektsantalet
  beskriver bladet självt.

Statusfiltret visas högst upp i sidpanelen endast när minst en sida har ett
problem, och listar sedan **Alla** plus de problemtyper som matchar sidor:
**Ändrad källa**, **Ersatt**, **OCR saknas eller inaktuell** och **Skalan
låst**. Varje knapp visar hur många sidor som matchar. Knapparna fungerar
med tangentbordet, det aktiva filtret exponeras som ett nedtryckt tillstånd,
och varje märke är en textetikett, så inget tillstånd beror enbart på färg.

Ett filter är en vy, inte en ändring: det förblir aktivt medan panelen
ritas om och skrivs aldrig till projektet. Om du drar ett kort och släpper
en ritning på panelen stängs det av medan ett filter döljer sidor, eftersom
släpppositionen skulle vara tvetydig; **Gå till sida**, namngivning,
platser och de andra sidåtgärderna fungerar fortfarande. Sidmenyn,
**Infoga sida**, **Flytta sidan till position…**, **Duplicera sida…** och
**Ta bort sida…** fungerar fortfarande eftersom de löser sidan via dess
stabila ID i stället för via den synliga kortpositionen. Välj **Alla** för
att ändra ordning eller släppa igen. Om ett filter inte matchar någon sida
säger panelen det i stället för att visa en tom lista.

Panelen monterar ett fönster av sidor runt den sida du arbetar med, så att
ett projekt med tusentals sidor förblir responsivt. När listan är längre än
ett fönster visar en intervallrad **Sidor 1–120 av 4000** med **Föregående**,
**Nästa** och ett hoppfält för sidnummer. Med ett aktivt statusfilter räknar
raden i stället de matchande sidorna, till exempel **Matchande sidor 1–20 av
20**, och hoppfältet går till den N:e matchande sidan. Hoppning centrerar
fönstret på den sidan och öppnar den; **Föregående** och **Nästa** flyttar
intervallet utan att ändra den aktuella ritningen. Navigering med
`PageUp` / `PageDown`, ett kortklick, en tangentbordsmove, en
bulkduplicering eller något kommando som flyttar den aktuella sidan utanför
fönstret centrerar om det automatiskt, så att sidan eller kopian du arbetar
med förblir synlig och fokuserad. En sida utanför det monterade fönstret har
inget kort på skärmen: nå den med intervallknapparna eller hoppfältet, eller
med **Flytta sidan till position…** för en omordning. Ingen sida tappas från
projektet, och varje sida behåller sitt stabila ID och förblir markerbar och
omordningsbar när dess fönster visas.

Förhandsbilder produceras på begäran: endast korten nära den synliga delen
av listan renderas, en sida i taget, och resultatet cachaas för sessionen.
Att öppna ett projekt med många sidor rasteriserar därför inte varje blad i
förväg. En mycket stor skannad TIF kan fortfarande ta en stund första gången
dess förhandsbild byggs; sidan i sig påverkas inte. Om du rensar projektet
eller tar bort en sida kasseras de cachade förhandsbilderna.

Högerklicka på en tom plats under sidkorten för att öppna **Lägg till
sidor…**. Menyn visas inte på ett sidkort, som har sin egen meny med
**Gå till sida**, **Byt namn på sida…**, **Ange plats…**, **Infoga sida
före…**, **Infoga sida efter…**, **Flytta sidan till position…**,
ritningskällåtgärderna från **Ritningskällor och hanterade kopior**,
**Byt källa…**, **Duplicera sida…** och **Ta bort sida…**. Tryck
`Shift+F10` eller menyatangenten på ett fokuserat sidkort för att öppna
samma meny utan en pekare.

Dubbelklicka på ett sidnamn för att byta namn på det inline. Namngivna sidor
visar sin titel på kortet och i titelraden; onamngivna sidor behåller den
automatiska etiketten **Sida N**. **Ange plats…** lägger till en valfri
byggnad och våning på bladet. Dessa etiketter används av
markeringsgrupperingen och följer en duplicerad sida, men de påverkar inte
mätningar, mängder eller exporter.

### Duplicera en sida

Högerklicka på ett sidkort och välj **Duplicera sida…**, eller tryck
`Alt` + `Shift` + `D`. Välj vad som ska kopieras:

- **Sidnamn** – namnet är redigerbart innan duplicering.
- **Sidskala** – behåller kalibreringen och skalans lås.
- **Markeringar och ritningar** – kopierar varje objekt på källsidan.

Kopian läggs till i slutet med ett nytt stabilt sid-ID och refererar till
samma källblad. Original-PDF:en eller TIF:en ändras aldrig. Sidsspecifik
lagersynlighet, låsinställningar, byggnads- och våningsetiketter följer
alltid kopian. Att duplicera en sida är strukturellt och kan inte ångras.
Det är användbart när samma ritning behöver en separat mängdning, till
exempel en sida för fönster och en annan för dörrar.

Markera flera kort med `Ctrl`/`Cmd`-klick eller `Shift`-klick och tryck
`Alt` + `Shift` + `D`, eller välj **Duplicera sida…** på ett markerat kort,
för att duplicera hela markeringen. Dialogen namnger det nya sidintervallet,
och kopiorna läggs till i projektordning som ett enda ångrasteg. Varje
befintlig sida behåller sitt ID och tillstånd; varje kopia får ett nytt ID
och kopierar skalan, namnet och markeringarna du väljer.

### Ändra ordning på, infoga och ta bort sidor

Dra ett sidkort, eller greppet i dess hörn, och släpp det på linjen mellan
två kort för att ändra projektets sidordning. Linjen följer pekaren vid den
position som kortet ska ta, och korten som kommer att flyttas tonas ned och
ringas in som hållna; linjen ritas ovanför panelen, så scrollning döljer den
aldrig. Panelen scrollar medan ett kort hålls nära sin övre eller nedre kant.
Dragning fungerar på de kort som fönstret för närvarande monterar; för att
flytta en sida från en annan del av projektet, hoppa till den först eller
använd **Flytta sidan till position…**, som når varje position.
`Ctrl/Cmd` + klick lägger till sidor i markeringen och `Shift` + klick
markerar ett intervall, så att dragning av ett markerat kort flyttar hela
markeringen som ett block. Markeringen förblir inuti det monterade fönstret
— om du flyttar intervallet eller ändrar ett filter tappas kort som inte
längre visas — så en bekräftelse namnger aldrig en markerad sida som inte
var på skärmen. Som standard förblir sidorna i en platt, ordnad lista och
varje kort namnger sitt källdokument när projektet har fler än ett.
Högerklicka på fliken **Sidor** och välj **Gruppera per källa** för att i
stället gruppera samma ordnade lista under en dokumentrubrik; gruppering
är en vy av ordningen och ändrar den aldrig. Ett släpp som korsar in i ett
annat dokument namnger det dokumentet på släpplinjen.
`Alt` + `Up` / `Down` flyttar markeringen en position och `Alt` + `Home` /
`End` flyttar den till ändarna; resultatet annonseras till skärmläsare.
`ArrowUp` / `ArrowDown` / `Home` / `End` flyttar fokus mellan kort utan att
ändra markeringen. Varje sida behåller sitt stabila ID, så objekt,
lager-sidtillstånd och sidinställningar stannar kvar hos bladet, och varje
släpp skriver en återställningskontrollpunkt. En omordning är också ett
ångrasteg: **Ångra** återställer den föregående sidordningen och behåller
bladet som var på skärmen i vy.

Sidmenyn erbjuder resten av arbetsflödet, och varje åtgärd finns också på
tangentbordet när ett sidkort eller arbetsytan har fokus. **Infoga sida
före…** och **Infoga sida efter…** namnger målet först, till exempel
**före sida 3 — Blad A-101**, och frågar innan de lägger till ytterligare en
post för samma källblad; `Alt` + `PageUp` / `PageDown` infogar före eller
efter den aktuella markeringen. **Flytta sidan till position…**
(`Alt` + `Shift` + `M`) listar varje position som faktiskt ändrar ordningen
och flyttar sidan eller hela markeringen dit som ett enda ångrasteg.
**Duplicera sida…** (`Alt` + `Shift` + `D`) öppnar dupliceringsalternativen;
med flera markerade kort duplicerar den hela markeringen som ett enda
ångrasteg. **Ta bort sida…** (`Alt` + `Shift` + `Delete`) ber om bekräftelse;
med flera markerade kort namnger bekräftelsen sidantalet. Sidnummer i
titelraden, Markeringar och rapporter följer den aktuella ordningen. Att ta
bort en sida eller en markering förblir en explicit, bekräftad åtgärd och
kan inte ångras.

Släpp en PDF- eller TIF-ritning på sidkorten för att lägga till dess sidor.
Infogningslinjen visar var sidorna kommer att hamna; om du släpper under det
sista monterade kortet placeras de nya sidorna efter det kortet, vilket är
projektets slut när fönstret visar den sista sidan. Den vanliga sidväljaren
och importens förkontroll visas innan något ändras, och hela importen är
ett ångrasteg. Om importen rekommenderar en hanterad kopia och du accepterar
den, bildar den verifierade kopian och de importerade sidorna fortfarande
ett ångrasteg; Ångra tar bort sidorna, medan den kopierade filen stannar kvar
på disk för projektdiagnostikens städning av oanvända kopior. Om du släpper ett
`.gridscalr`-projekt här öppnas eller ersätts inte det aktuella projektet;
använd i stället **Arkiv → Importera → Importera sidor från projekt…**.

**Ta bort sida…** tar bort den sidposten, dess objekt och dess
lager-sidtillstånd. `Alt` + `Shift` + `Delete` öppnar samma bekräftelse.
Markera flera kort först för att ta bort dem tillsammans; en bekräftelse
namnger sidantalet, en återställningskontrollpunkt skrivs och varje
sidkaskad tillämpas i en genomgång. Senare sidor numreras inte om i den
sparade filen; endast deras visade nummer ändras. Borttagning är
strukturell och kan inte ångras. Ett projekt kan sakna sidor helt.

### Byt en källritning

Högerklicka på ett sidkort och välj **Byt källa…** när en ritning ges ut på
nytt med sidor i en annan ordning eller med ett blad som saknas. Välj den
nya PDF:en eller TIF:en och mappa sedan varje projektsida till en sida i den
nya filen. En TIF omvandlas till sin härledda PDF före mappningen och
kontrolleras mot den råa TIF-filen, så en skannad revidering följer samma
regler som en PDF. Standardmappningen är samma sidposition; mappa om
raderna när blad bytte plats. Mappade sidor behåller sitt ID, sina
markeringar och sina sidinställningar. Sidor utan mappning stannar kvar hos
den gamla källan, markerade **Ersatt källa**, tills du granskar dem och
använder **Ta bort ersatta sidor…**. Varningar om kalibrering, sidstorlek
och ritningsskala visas innan du tillämpar, och värdena behålls; kontrollera
dem efter att du bytt källa. Originalfilerna ändras aldrig.

Att ersätta en hanterad kopia behåller det hanterade läget: den nya PDF:en
kopieras till `<projekt>.drawings/` och verifieras innan projektet ändras,
och dokumentets originalsökväg och kontrollsumma ersätts med det nya valet.
Den gamla hanterade filen tas inte bort. Den är nu orefererad och listas av
projektdiagnostikens oanvända hanterade kopior så att du kan ta bort den
explicit. Om den nya PDF:en inte kan kopieras avbryts ersättningen och
dokumentet behåller sin föregående källa. En TIF-ersättning förblir en
referens eftersom dess härledda PDF är härledd data: cachen byggs om från
den nya skanningen och blir aldrig en hanterad källa.

### Börja med ett tomt projekt

**Arkiv → Nytt projekt** erbjuder **Tomt projekt** bredvid en PDF-import,
**Skapa från markering** och ett blad. Ett tomt projekt börjar utan dokument
och utan sidor, men behåller sina inställningar, kategorier, antalstyper och
standardlager. Lägg till sidor eller importera projektsidor när du är redo.

### Importera sidor från ett annat projekt

Använd **Arkiv → Importera → Importera sidor från projekt…**, eller
högerklicka på det tomma området under sidkorten och välj **Importera sidor
från projekt…**, när arbete delades mellan två `.gridscalr`-filer.

1. Välj källprojektet.
2. Väljaren grupperar dess sidor per källdokument. Varje kort visar
   bladförhandsvisningen, sidnamnet, platsen och objektsantalet. Inga sidor
   är markerade först.
3. Markera de sidor du behöver och välj **Importera**.

Sidorna läggs som standard till efter de befintliga sidorna. Befintliga
sidnummer flyttas inte om du inte ändrar ordning på eller tar bort en sida.
Källprojektet är skrivskyddat och ändras aldrig.

- **Varje importerad sida får sina egna lager.** Nya sidscoped lag använder
  källlagrens namn, färger, opacitet, synlighet och låstillstånd. Objekt
  slås aldrig ihop i lager som redan finns på en annan sida. Lager med
  samma namn från olika sidor förblir separata objekt och visas när deras
  sida öppnas.
- **Kopierade siddata:** sidnamn, byggnad och våning, kalibrering och
  skalans lås, OCR-text och varje objekt på sidan. Driftkortets
  titelblocks-fält kopieras exakt.
- **Sammanslagna projektdata:** endast de kategorier, antalstyper,
  linjetyper och inbäddade bilder som de importerade objekten faktiskt
  använder. Matchande kategorier återanvänds efter namn; motstridiga namn
  behåller destinationsprojektets inställningar.
- **Saknade PDF:er:** en sida vars PDF inte kan hittas förblir markerbar i
  väljaren och markeras **Filen saknas** utan förhandsvisning. Använd
  **Hitta…** på dess grupp för att lösa filen innan import, eller markera
  sidorna ändå och lös den i förkontrollen med **Länka om…**. En saknad sida
  hoppas aldrig över tyst: **Importera sidor** förblir inaktiverad tills
  dokumentet har länkats om eller du väljer **Hoppa över sidorna**, vilket
  tappar dess markerade sidor med en varning. En TIF-sida är tillgänglig när
  dess härledda PDF är inbäddad, dess cache finns bredvid projektet, eller
  dess originalskanning kan nås så att cachen kan byggas om; en TIF utan
  något av detta förblir inaktiverad i väljaren, och öppnande av projektet
  erbjuder i stället **Hitta skanningen…**.
- **Ångra:** hela importen är ett steg. `Ctrl/Cmd+Z` tar bort de importerade
  sidorna och deras lager; `Ctrl/Cmd+Shift+Z` tar tillbaka dem. De importerade
  PDF:erna stannar kvar i minnet tills projektet stängs eller ersätts,
  vilket gör gör om omedelbart.
- **Enheter och metadata:** destinationsprojektet behåller sina enheter,
  metadata, inställningar, sparade markeringsvyer och antalförinställningar.
  Importerade mätningar behåller sin geometri och visas i destinationens
  enheter.
- **Förkontroll:** innan något ändras visar GridScalr de sidor, objekt,
  dokument, kategorier, antalstyper, linjetyper och bildtillgångar som
  kommer att läggas till. Tabellen **Källfiler** visar varje markerat dokument
  med dess verifierade tillstånd. En saknad PDF erbjuder **Länka om…**;
  ersättningen kontrolleras för läsbarhet, sidantal och SHA-256-kontrollsumma
  innan den används. Den erbjuder också **Hoppa över sidorna**, vilket är
  den explicita bekräftelsen att dess markerade sidor tappas; medan ett
  saknat dokument varken har länkats om eller hoppats över namnger
  sammanfattningen det och **Importera sidor** förblir inaktiverat. En annan
  kontrollsumma eller ett annat sidantal accepteras aldrig tyst:
  **Importera sidor** förblir inaktiverat tills du väljer **Använd ändå**
  för den filen, eller länkar om en korrekt kopia. **Glöm omlänkning**
  återför dokumentet till sökvägen som registrerats i källprojektet. Om en
  importerad mätning länkar till ett rum eller mängdschema, eller bär ett
  anpassat värde, som inte finns i det här projektet namnger förkontrollen
  antallen. **Rensa olösta länkar** är av som standard; när det är på rensar
  committen den hängande rumlänken, tar bort en placerad tabell vars
  mängdschema saknas och tappar de anpassade värdena, och antallen
  rapporteras efter importen. Register slås aldrig ihop eller mappas om, och
  källprojektet och källfilen förblir orörda. Sammanfattningen bredvid
  **Importera sidor** visar alltid det aktuella tillståndet för saknad fil,
  överhoppad sida och ändrad fil. Välj **Avbryt** för att lämna båda
  projekten och varje källfil orörda.
- **Proveniens:** varje importerad sida lagrar källprojektets ID, källfilens
  SHA-256, storlek och ändringstid, källsidans ID, importtiden och
  GridScalr-versionen. Hashen beräknas över de råa `.gridscalr`-bytena, så
  den matchar kontrollsumman som visas för paket och säkerhetskopior. Sidor
  som importerats av en äldre version behåller sin historiska hash, vilken
  beräknades från den avkodade texten; GridScalr skriver inte om den.
  Proveniens är additiv valfri data i schema 25; äldre filer läses in
  oförändrade och får aldrig påhittad proveniens. Markera sidan och öppna
  **Egenskaper** för att se ett skrivskyddat avsnitt **Importerad sida** med
  det förkortade källprojekt-ID:t, den korta revideringshashen och storleken,
  revideringstiden, källsidan och importtiden. En vanlig sida visar inget
  proveniensavsnitt, och en felaktig post utelämnas i stället för att visas.
- **Paket:** `.gridscalr.zip` kan inte importeras direkt. Packa upp paketet
  först och välj `.gridscalr`-filen inuti det.

Förhandsvisningen visar bladets bakgrund, som sidpanelen; markeringar
komponeras inte in i miniaturen. Använd sidnamnet och objektsantalet för att
identifiera rätt kort.

För att ersätta ett blad som redigerades i fel projekt, importera det
korrigerade bladet först och ta sedan bort den gamla sidan. De senare
sidorna behåller sina stabila ID och sina mätningar, så det korrigerade
bladet tar den gamla positionen och de visade numren efter det flyttas ned
ett steg. Att ta bort en sida är fortfarande ett separat strukturellt steg
och kan inte ångras.

### Projektintegritet och projektdiagnostiken

GridScalr kontrollerar ett projekts interna referenser före en vanlig
sparning och efter att en fil öppnats. Kontrollerna täcker dubbla ID:n för
dokument, sida, lager, objekt, tillgång, kategori, antalstyp, linjetyp,
antalförinställning och markeringsvy; saknade sidor, lagers hemsidor,
sidtillstånd, kategorier, antalstyper, linjetyper, bildtillgångar och
rapportlogotyper; sidintervall, kopierad sidproveniens, OCR-källrevidering,
tillgångars MIME-/dataöverensstämmelse och geometri för bilder eller
textrutor. Noll sidor och noll dokument är giltiga, inte korrupta.

- **Vanlig sparning:** fel blockerar sparandet och öppnar
  **Projektdiagnostiken**. Varningar listas och kan godkännas. Ett rent projekt
  sparas normalt.
- **Rundvandring:** efter serialisering tolkar GridScalr resultatet tillbaka
  och kontrollerar att inga dokument, sidor, lager, objekt, tillgångar,
  kategorier, antalstyper, linjetyper, antalförinställningar eller
  markeringsvyer skulle tappas innan det skriver.
- **Inläsningsrapport:** när ett öppnat projekt innehåller tappade,
  reparerade eller ogiltiga data namnger inläsningsrapporten det i stället
  för att filtrera det tyst.
- **Projektdiagnostiken:** öppna den från **Arkiv → Underhåll →
  Projektdiagnostik…**, eller från en blockerad sparning eller en
  inläsningsrapport. Den listar problem efter allvarlighetsgrad och entitet.
  Filtrera listan efter allvarlighetsgrad, entitetstyp eller
  reparations-tillgänglighet; ett filter avgränsar bara listan – det ändrar
  aldrig vilka reparationer som är tillgängliga – och **Välj alla visade
  reparationer** lägger bara till reparationerna för de filtrerade
  problemen. Varje reparation visar hur många ändringar den skulle göra, och
  förhandsvisningen listar de konkreta dubblettomnamngivningarna (`från →
  till`) och de hängande referenserna den skulle ta bort, med fel- och
  varningsantal före och efter. Bocka för de reparationer du vill ha och
  välj **Använd valda reparationer**; endast de typerna tillämpas. En
  reparation ändrar endast en kopia i minnet; **Spara reparerad kopia…**
  skriver den kopian till en ny fil. Om du avbryter skrivs ingenting och det
  öppna projektet lämnas oförändrat. Källprojektet repareras aldrig på
  plats.
- **Källor:** projektdiagnostiken kontrollerar också varje extern ritning och rapporterar
  den som tillgänglig, saknad eller ändrad, och skiljer referensritningar
  från hanterade kopior. En saknad eller ändrad källa är en varning, aldrig
  ett sparfel. **Länka om…** öppnar det befintliga omlänkningsflödet för den
  ritningen, och **Kopiera till projektet** lagrar en tillgänglig referens
  som en hanterad kopia. Källåtgärder erbjuds endast medan projektet är
  öppet och skrivbart; en inläsningsrapport kontrollerar tillgängligheten
  utan att ändra någonting. Efter en reparation i minnet, spara den
  reparerade kopian först – källåtgärder förblir inaktiverade tills dess så
  att den reparerade kopian och det öppna projektet inte kan divergera.
- **Oanvända hanterade kopior:** samma avsnitt listar varje fil i projektets
  ritningsmapp som inget dokument refererar till, med dess storlek och
  totalen. Markera kopiorna, välj **Ta bort oanvända ritningar…**, granska
  hela listan och antalet, och bekräfta. Listningen och
  referensuppsättningen kontrolleras igen omedelbart före borttagningen, så
  att en kopia som fortfarande refereras, eller blev refererad medan dialogen
  var öppen, hoppas över. Ingenting tas bort automatiskt. En borttagen kopia
  går till operativsystemets papperskorg när det är tillgängligt; annars
  flyttas den till en tidsstämplad `.removed`-mapp bredvid projektet, och
  projektdiagnostiken rapporterar den sökvägen så att du kan återställa eller ta bort
  filerna själv. Åtgärden är inaktiverad för ett skrivskyddat projekt och när
  mappen inte innehåller någon oanvänd kopia.
- **Endast visning:** välj **Öppna endast visning** i en inläsningsrapport
  för att inspektera det skadade projektet utan att ändra det. Använd
  **Spara en kopia…** eller **Spara reparerad kopia…** för att behålla arbete.
- **Diagnostik:** **Exportera diagnostik…** skriver en teknisk textfil med
  problemkoder, entitetstyper och antal. Den innehåller inga ritningsnamn,
  etiketter, projektmetadata eller filsökvägar.

### Ta bort en sida

Om du importerade fel ritning, ta bort sidan från fliken **Sidor**:

1. Högerklicka på sidkortet och välj **Ta bort sida…**.
2. Bekräfta varningen.

Att ta bort en sida:

- Tar bort alla mätningar, överstrykningar, bilder och sidans skala som
  lagrats på den sidan.
- Behåller varje annan sidas stabila ID, mätningar och sidtillstånd. Endast
  de visade sidnumren efter den flyttas ned ett steg.
- Tar bort källdokumentreferensen när dess sista kvarvarande sida tas bort.
  Original-PDF- eller TIF-filen på disk ändras aldrig.
- Kan inte ångras.
- Lämnar tomma sidscoped lager kvar. Ta bort dem från lagerpanelen om de
  inte längre behövs.

Ett projekt kan ha noll sidor. Ett tomt projekt är giltigt, och du kan
öppna en ritning eller lägga till ett blad eller en tom sida när som helst.

## Ange sidans skala

En sidskala krävs för verkliga längd- och areavärden. Skalan lagras per sida.

### Kalibrera mot ett känt mått

1. Välj **Kalibrera** i verktygsfältet, eller öppna chippen för sidans skala i
   statusraden och välj **Kalibrera…**.
2. Klicka på ändarna av ett mått med känd verklig längd.
3. Ange längden och välj dess enhet (mm, cm, m, in, ft eller yd).
4. Tillämpa eventuellt skalan på varje sida och uppdatera befintliga
   mätningar.

![Kalibreringsdialog med en känd längd och alternativ för att uppdatera mätningar](screenshots/calibration.png)

### Ange en tryckt skala

Välj **Manuell skala…** från chippen för sidans skala i statusraden och ange
det tryckta ritningsförhållandet som `1:N`. Förinställningar för 1:50,
1:100, 1:200 och 1:400 finns tillgängliga.

Manuell skala förutsätter att PDF-sidan har sin fysiska pappersstorlek:
1 mm på papper motsvarar N mm i den verkliga världen. Den ersätter en
referenskalibrering på de berörda sidorna och ritar ingen referenslinje
eller kalibreringsetikett.

### Tillämpa och lås

- **Tillämpa på alla sidor** kopierar skalan men inte låset, och hoppar över
  låsta sidor.
- **Lås skala** förhindrar ändring av skalan via kalibrering, manuell skala,
  redigering eller rensning. Låset kan ångras och påverkar inte mätningar,
  exporter, zoom eller sidnavigering.
- Om du rensar en sidskala tas inga mätningar bort. Mätningar som skapades
  medan en sida var kalibrerad behåller en skalögonblicksbild och sina
  ursprungliga värden.

När en mätning behåller en äldre skala än sidan visar Markeringar och
Egenskaper en liten varning på det värdet, till exempel `Uppmätt vid 1:50;
sidan har nu 1:100`. Om du kalibrerar om med **Uppdatera befintliga
mätningar** rensas varningen; värdet ändras aldrig tyst.

Mätningar utan skala visas i PDF-punkter (`pt` / `pt²`) och utesluts från
mängdtotaler.

## Mäta

Mätningar läggs till i det aktiva **mätlagret**. Välj mållagret i
den utfällbara mätpanelen eller på fliken Lager. Mätpanelen listar endast de
mätlager som kan ta emot ett objekt på den öppna sidan: dolda, låsta och
endast-andra-sidor-lager lämnas utanför. Nya mätningar använder en
linjetjocklek i pappersrymden på **0,75 pt**; ändra den i
**Egenskaper → Linjetjocklek** från 0,25 till 8 pt. Linjetjockleken lagras
per objekt och används av PDF-exporten. Medan du ritar använder
förhandsvisningen mållagrets färg, så den färdiga mätningen matchar färgen
du såg under mätningen.

Radie, diameter och båge delar en knapp **Cirkel och båge** i
verktygsfältet, och vinkel och lutning delar en knapp **Vinkel och
lutning**. Klicka på knappen för att öppna mätpanelen med den senast
använda varianten redan aktiv, eller långtryck/högerklicka på den för samma
mätpanel. Om du väljer en annan variant aktiveras den och mätpanelen
stängs. Kortkommandona `Q`/`W`/`Z` och `E`/`J` fortsätter att fungera
direkt.

### Längd

Välj **Längd** (`L`) och klicka på varje vertex. Tryck `Enter` eller
dubbelklicka för att avsluta. Håll `Shift` för att låsa vinkeln.

Längdmätningar kan använda en **Heldragen** eller **Streckad** linjestil i
Egenskaper. Med **Smarta längdetiketter** aktiverade använder metriska
längder under 1 m projektenheten och längre värden växlar till meter. Dra
värdeetiketten på planen för att placera den manuellt när etiketterna är
trånga; en synlig ledarinje kopplar den till närmaste punkt på linjen eller
konturen. Högerklicka på etiketten för **Återställ etikettposition** eller
**Välj kopplingspunkt…** och klicka sedan på exakt punkt på linjen. Samma
dragning och storleksändring av etiketten fungerar för areor och antal.

### Radie och diameter

Välj **Radie** (`Q`) eller **Diameter** (`W`), klicka på cirkelns centrum
och sedan på en punkt på cirkeln. Radien visar `R 4,20 m`; diametern visar
`Ø 8,40 m`. Cirkeln ritas på planen och värdet använder sidans skala.
Centrum- och kantpunkterna förblir redigerbara.

### Båge

Välj **Båge** (`Z`) och klicka sedan på startpunkten, en punkt på kurvan
och slutpunkten. Värdet är båglängden längs cirkeln genom de tre punkterna.
En kollinjär trepunktsbåge är ogiltig och skapas inte.

Radie-, diameter- och bågmätningar använder samma vägar som längder för
kategori, rum, etikett, synlighet, lås, avdragsfri mängd och PDF-export. De
grupperas som **längd**-rader i mängdrapporten.

### Vinkel

Välj **Vinkel** (`E`) och klicka sedan på första strålen, vertex och andra
strålen. Etiketten visar vinkeln i grader. De två strålarna och vinkelbågen
ritas på planen; de tre punkterna förblir redigerbara. Vinklar är
dimensionslösa, så de kräver ingen kalibrerad sida.

### Lutning

Välj **Lutning** (`J`) och klicka på sträckans start och slut. Värdet är den
ritade lutningen: stigning delat med längd, visat som en procent, med den
motsvarande vinkeln som sekundärtext. Detta är en geometrisk lutning från
de två punkterna, inte en höjdindata. Lutning är dimensionslös och kräver
ingen kalibrerad sida.

### Volym

Välj **Volym** (`M`) och rita en polygon som en area, avsluta sedan med
`Enter` eller ett dubbelklick. GridScalr öppnar en dialog **Volymdjup** där
du anger höjden i projektets längdenhet. Dubbelklicka senare på volymen
eller dess etikett för att ändra djupet, eller använd **Egenskaper →
Djup**; etikettens högerklicksmeny har också **Ange volymdjup…**. Värdet är
polygonarea × djup, visat i motsvarande kubikenhet (`m³`, `ft³` och så
vidare). Volym använder sidans skala, kategori, rum och inställningar för
spill/avrundning, och exporteras i ritnings-PDF:en. Som en areaetikett kan
en volymetikett låsas inuti sin uppmätta form från etikettens
högerklicksmeny.

### Area

Välj **Area** (`A`) och klicka på **Polygon**, **Rektangel** eller
**Ellips** i den utfällbara mätpanelen; den aktuella formen markeras med en bock.
Samma mätpanel finns ett klick bort från verktygsfältets Area-knapp eller
från sammanfattningen i kontextraden.

- **Polygon** fungerar klick för klick. Klicka runt omkretsen och klicka
  sedan på första vertex eller tryck `Enter` för att stänga den.
- **Rektangel** och **Ellips** är snabbareor som ritas genom att dra från
  ett hörn till det motsatta hörnet.
- Håll `Shift` medan du drar en snabbarea för att göra en kvadrat eller en
  cirkel.
- Välj **Lägg till** eller **Dra av** under **Arealäge** i
  mätpanelen innan du ritar. Avdrag dras av inom samma kategori och
  rum.
- Kontextraden visar den aktuella formen och arealäget i sin kompakta
  sammanfattning; klicka på den för att ändra dem.

### Räkna

Välj **Räkna** (`C`), välj en antalstyp för projektet och klicka på planen.
Varje räkning är som standard en del och använder den vektorglyf som
tilldelats dess typ. Ange **Delar per objekt** i Egenskaper när en symbol
representerar flera identiska objekt, eller tillämpa det på ett blandat
urval i en ångningsbar åtgärd.

Den utfällbara mätpanelen har också ett fält **Delar** för nya räkningar och en
väljare för **Förinställning**. Välj en sparad förinställning för att
återställa dess antalstyp, kategori, rum och delar, eller använd **Spara
förinställning** för att behålla den aktuella kombinationen för senare. Ta
bort en förinställning från samma mätpanel när den är markerad. Öppna
mätpanelen med ett klick på verktygsfältets Räkna-knapp eller från
sammanfattningen i kontextraden.

Hantera typer i **Mängdningsarbetsyta → Definitioner → Objekt** (det äldre
menyvalet **Visa → Mängdning – inställningar…** öppnar samma vy). Mätta objekt
(kategorier) och räknade objekt (antalstyper) ligger i en tabell med sex kolumner.
Inbyggda antalstyper namnges av gränssnittsspråket och kan inte byta namn
eller tas bort. Lägg till ett räknat objekt, välj en av de fem
inbyggda glyferna och byt namn på det senare; om du tar bort en anpassad typ
flyttas dess räkningar till **Övrigt**. Antalmängder matar planens etikett,
markeringarnas värde, mängdrapporten och exporterna CSV, XLSX och PDF.
Mängdrapporten behåller en rad per antalstyp, så ett antalschema för dörrar,
fönster och inredning kollapsar inte längre till en enda Antal-rad.

Använd i **Markeringar** kolumnen **Antalstyp**, filtret för antalstyp och
grupperingen **Antalstabell**. Ritnings-PDF:ens teckenförklaring visar
glyfen, typen och totalen för varje räknat objekt.

![Avsnittet Objekt i Mängdningsarbetsytans Definitioner med mätta kategorier och anpassade räknade objekt](screenshots/takeoff-settings-objects.png)

![Markeringstabell grupperad efter antalstyp](screenshots/count-schedule.png)

### Mätetiketter

Etiketter är anteckningar i pappersrymden: storleken på arbetsytan matchar
den exporterade PDF:en vid varje zoom. Markera en mätning och dra det
kvadratiska handtaget i etikettens nedre högra hörn för att ändra dess
storlek, eller ange **Egenskaper → Etikettstorlek** från 4 till 16 pt.
**Återställ etikettstorlek** i Egenskaper eller etikettens kontextmeny
återför den till projektstorleken. En automatisk areaetikett centreras och
krympas ned till 4 pt om det behövs för att stanna innanför arean. Först när även
minimistorleken inte får plats flyttas den utanför med en ledarinje.
Radie-, diameter-, båg-, vinkel- och lutningsetiketter placeras alltid
utanför sin geometri med en ledarinje, så värdet aldrig täcker den uppmätta
kurvan, strålen eller linjen.

Högerklicka på en areaetikett och välj **Lås innanför området**, sedan
**Mitten**, **Överst till vänster**, **Överst till höger**, **Nederst till
höger** eller **Nederst till vänster**. Etiketten flyttas inuti den uppmätta
arean och använder största storlek som får plats, upp till
projektstorleken eller storleken per mätning. Detta är användbart på
A4-blad, där en 6 pt-etikett annars skulle täcka det mesta av rummet. Dra
etiketten för att släppa låset och behålla den anpassade storleken, välj
**Släpp** i samma meny, eller använd **Släpp innanför området** i
Egenskaper.

Projektets etikettstorlek och kompakta areaetiketter finns i
**Inställningar → Projektinställningar… → Mätningar → Mätetiketter**.
Kompakta areaetiketter visar `P 14,48 m` i stället för
`Omkrets 14,48 m`; inspektören och CSV behåller den fullständiga
formuleringen. Befintliga projekt behåller den fullständiga formuleringen
tills inställningen aktiveras.

### Kategori och rum

Medan ett mätverktyg är aktivt visar kontextraden en kompakt sammanfattning
**Ny mätning** med aktuell kategori, rum, typ, arealäge och mållager.
Klicka på den, eller klicka på ett mätverktyg i verktygsfältet, för att
öppna den utfällbara mätpanelen. Mätpanelen ändrar kategori, rum, antalstyp, delar,
areaform, lägg-till/dra-av-läge och mållager på ett ställe. Det senaste
valet behålls för nästa mätning. Rumsnamn kompletteras automatiskt från rum
som redan använts i projektet. Det finns ingen separat popup för
mätinställningar; kontextraden är en avläsning som öppnar samma
mätpanel.

![Utfällbar mätpanel med kategori, rum, areaform, arealäge och mållager](screenshots/measure-flyout.png)

Ändra en mätningens kategori, rum, arealäge, linjestil eller antalstyp
senare i **Egenskaper**, eller för flera markerade mätningar på en gång. När
en markering är markerad ligger en rubrik som namnger markeringen och dess
lager överst i Egenskaper, så det är tydligt om en ändring gäller den
markerade markeringen eller hela lagret. Inställningarna är uppdelade mellan
objektets egen flik (**Mätning & mängd** för en mätning), som håller kategori,
rum, arealäge och antalstyp, och fliken **Utseende**, som håller linjestil,
färg och etikettinställningar; använd `←` och `→` på den fokuserade fliken
för att växla.

### Anpassade fält

Anpassade fält registrerar dina egna egendomsdata, såsom brandklass,
komponenttyp eller skick, på en mätning. Definiera dem i
**Mängdningsarbetsyta → Definitioner → Fält → Hantera fält…**.

![Avsnittet Fält i Mängdningsarbetsytans Definitioner som listar mät- och utrymmesfälten, deras gäller-regler och fältuppsättningarna](screenshots/takeoff-settings-fields.png)

- **Lägg till fält** öppnar redigeraren. **Etikett** är vad Egenskaper
  visar. **Nyckel** är den stabila identifieraren som används av
  mängdscheman och CSV och kan inte ändras efter att fältet skapats.
  **Omfattning** är **Mätning** eller **Utrymme**; utrymmesfält visas i
  utrymmesformuläret i vyn **Utrymmen**.
- Välj en **Typ**: text, tal, tal med enhet, ja eller nej, datum, ett av
  alternativen eller flera av alternativen. Ett alternativs id förblir
  stabilt medan dess etikett kan ändras. Talfält kan ange ett lägsta och ett
  högsta värde, och textfält en maximal längd.
- **Obligatoriskt** markerar ett fält som bör fyllas i. Inspektören varnar
  medan värdet är tomt, men projektet sparas ändå.
- **Standardvärde** skrivs när du tillämpar en fältuppsättning.
- **Endast för dessa mätningar** begränsar fältet till objekttyper,
  kategorier och antalstyper. Lämna allt omarkerat för att visa fältet för
  varje mätning.
- Ändra ordning på fälten med pilknapparna. **Ta bort** frågar först när
  fältet innehåller värden, namnger antalet och tar bort dessa värden i
  samma ångrasteg.
- En **fältuppsättning** grupperar fält du ofta fyller i tillsammans. Välj i
  Egenskaper uppsättningen och klicka på **Tillämpa fältuppsättning** för
  att fylla i varje medlems standardvärde. Befintliga värden skrivs aldrig
  över, och mätningen kopplas inte till uppsättningen. En fältuppsättning kan
  också sparas som ett återanvändbart **fältuppsättningsverktyg** i
  Verktygslådan med **Spara som fältuppsättningsverktyg…** på raden här eller
  i fältredigeraren; se [Verktygslådan](#verktygslådan).

I **Egenskaper** listar avsnittet **Fält** på objektets egen flik de fält
som gäller för den markerade mätningen. Varje typad inmatning valideras när du lämnar den: ett
ogiltigt tal, datum eller alternativ visar ett meddelande och lagras inte,
medan övriga fält fortsätter att spara normalt. Ett lagrat värde som inte
längre matchar sitt fält rapporteras med en tydlig åtgärd; GridScalr
tolkar det aldrig om som en annan typ.

![Dialogen Anpassade fält i GridScalr ovanpå avsnittet Fält i mängdningsarbetsytans Definitioner, med fliken Fält inställd på omfattningen Mätning och listan över fälten Fire class och Condition](screenshots/fields.png)

![Avsnittet Fält i Egenskaper för en markerad våningarea med ett textvärde, ett valvärde och en fältuppsättningsåtgärd](screenshots/fields-inspector.png)

Ett fälts typ kan endast ändras medan det saknar lagrade värden, och ett
enumalternativ som används kan inte tas bort. Skapa ett nytt fält när
befintliga data måste behålla sin typ.

Fältvärden visas inte i markeringstabellen eller i mängdernas CSV/XLSX-
rapporter. De visas som kolumner i mängdscheman (arbetsytans **Mängdscheman**,
sedan **+ Nytt schema…**) och i mängdschemats CSV-rundvandring. Se
[Kända begränsningar](limitations.md).

### Fästning

När **Fäst till geometri** är aktiverat i **Projektinställningar** kan
punktplacering låsa till:

- Ändpunkter och hörn på synliga markeringssegment, inklusive schematiska
  symbolportar
- Segmentmittpunkter
- Korsningar mellan raka markeringssegment

Med ett ritverktyg aktivt visas markören så snart pekaren är över ett mål,
innan första klicket. Fästmarkören namnger måltypen. Dolda objekt och dolda
lager lämnar aldrig fästmål; låsta men synliga objekt gör det. Ange
fästavståndet i Inställningar från 2 till 24 skärmpixlar.

## Rum och utrymmen

Öppna vyn **Utrymmen** i **Mängdningsarbetsytan** (**Visa → Utrymmen…** eller
`Ctrl+Alt+R`) för att behålla ett register över byggnader, våningar, rum och
zoner bredvid ritningen. Vyn har ett sökbart utrymmesträd i vänsterpanelen,
hela utrymmesformuläret i mitten och en detaljinspektör till höger. En byggnad
innehåller våningar, och en våning innehåller rum eller zoner. Varje rad i
trädet visar det indragna namnet och rumsnumret, typen, arean med sin källa
(uppmätt, manuell eller saknad) och radåtgärderna. Sökfältet filtrerar på namn,
rumsnummer eller typ och håller byggnaden och våningen för en träff synlig;
utökade och ihopfällda grenar är sessionsdata.

![Vyn Utrymmen i GridScalrs mängdningsarbetsyta med utrymmesträdet för Main building, Ground floor och två rum i vänsterpanelen, hela utrymmesformuläret i mitten och inspektören för kopplade areamätningar till höger med det valda rummet Office och dess manuella area](screenshots/spaces.png)

- **Nytt utrymme** lägger till ett utrymme. Välj **Typ**, **Överordnat**, och
  sedan det rumsnummer, namn, våning, användning och status som gäller;
  **Areakälla** väljer uppmätt eller manuell area. **Sida** länkar utrymmet till
  en ritningssida; länken är valfri. Anpassade fält med omfattningen Utrymme
  visas i samma formulär.
- Redigering ändrar valfritt av dessa värden, inklusive det överordnade.
  Ett utrymme kan inte bli sitt eget överordnade eller hamna under ett av
  sina egna barn.
- Använd **•••**-menyn på en rad för att flytta ett utrymme uppåt eller nedåt
  bland dess syskon, visa dess kopplade mätning på ritningen eller ta bort det.

### Areakälla

**Areakälla** avgör var arean kommer ifrån; arean lagras aldrig två gånger.

- **Mätt från kopplade areamätningar** summerar de synliga areamätningar som
  kopplats till utrymmet: tillägg minus avdrag, omvandlat till m². Om ingen
  mätning är kopplad visar raden **Saknas** och en varning; GridScalr faller
  aldrig tillbaka på ett manuellt värde på egen hand.
- **Manuell area** lagrar värdet du skriver. Så snart en areamätning
  kopplats vinner det uppmätta värdet och raden rapporterar att det manuella
  värdet inte används.
- Dolda mätningar och dolda lager utesluts från arean. Låsta mätningar ingår.
- Om en kopplad mätning saknar sidskala rapporteras arean som saknad i
  stället för att presentera en delsumma.

### Koppla en mätning

1. Öppna vyn **Utrymmen** i **Mängdningsarbetsytan** och använd utrymmesradens
   **+**-länkåtgärd (**Länka mätningar till …**) eller **−**-avlänkåtgärd
   (**Avlänka mätningar från …**). Arbetsytan minimeras så ritningen blir synlig.
2. En flyttbar, icke-modal panel ligger kvar ovanför ritningen. Klicka på en
   eller flera synliga, olåsta areamätningar på ritningen (eller använd panelens
   mätlista) och välj **Lägg till mätningar** eller **Avlänka mätningar**;
   **Avbryt** eller `Esc` avslutar utan att ändra något.
3. Bekräftelse tillämpar hela urvalet i ett ångrasteg och återvänder till vyn
   **Utrymmen** med målutrymmet markerat. Avbryt återvänder till vyn
   **Utrymmen** med målutrymmet markerat och fokus på radens åtgärd, utan att
   ändra projektet.

Länkval markeras med temats accentfärg och heldragna konturer och avlänkval med
farofärgen och streckade konturer, båda med minskad opacitet så ritningens
geometri och lager förblir läsbara. Ogiltiga mål (dolda, låsta, inte
areamätning, redan kopplade eller inte kopplade till utrymmet) förklaras i
panelen och på ritningen och listas efter de valbara mätningarna under
**Inte tillgängliga på sidan**; mätningar utanför mängdning eller utan sidskala
går fortfarande att välja med varningar, och mätningar som blir ogiltiga före
bekräftelse hoppas över och rapporteras. Tomma sidor och sidor utan valbara
mätningar visar en förklaring i panelkroppen med nästa steg (byt sida eller
avbryt) i stället för att upprepa den i sidfoten. Panelen har ett fast huvud och
en fast sidfot runt en rullningsbar lista; bekräfta och avbryt förblir synliga
när många mätningar rullas, och när en vald rad tas bort flyttas fokus till
nästa eller föregående borttagningskontroll (eller motsvarande mätknapp när
ingen återstår) utan att listan hoppar. Panelen kan dras med pekare, penna eller
touch och kläms till fönstret, även i smala fönster. Ledtexten följer
inmatningen: skrivbordet anger Esc, `Space` + dra, mittenknappen, mushjulet och
`Ctrl/Cmd`-zoom, medan en grov pekskärm anger tryck och tvåfingersdrag/-nyp samt
hänvisar till Avbryt eller stängningskrysset.
Medan flödet är öppet är ritverktygen och Verktygslådan låsta med en notis i
panelen; använd `Space` + dra, mittenknappen eller tvåfingersdrag för att
panorera, mushjulet, nyp eller `Ctrl/Cmd +/−` för att zooma, `Page Up`/`Page Down`
för sidor samt ångra/gör om eller spara. På touch väljer ett tryck en yta; ett
tryck som avbryts av rörelse eller ett andra finger väljer ingenting, och
tvåfingersdrag/-nyp lämnar markeringen och notisen oförändrade. Esc, Avbryt,
stängningskrysset eller panelens standardavslut avbryter utan ändringar.
Redigerbara fält, toppmenyer, dialoger och modala ytor behåller sin egen
tangentbordshantering, och ritningens vanliga markering påverkas inte.
Inspektören till höger erbjuder också **Länka mätning…**, som öppnar en dialog
med areamätningarna som kan länkas till det valda utrymmet, och en
avlänkkontroll bredvid varje kopplad mätning. Varje länk, flytt och avlänkning
är ett ångrasteg.

En länk flyttar mätningen in i utrymmet; om du länkar den till ett annat
utrymme flyttas den igen. Låsta och dolda mätningar kan inte kopplas (eller
väljas i ritningsflödet), och endast areamätningar kan kopplas. Inspektören
flaggar en kopplad mätning som är dold, låst, utanför mängdning eller saknar
sidskala. **Visa på ritningen** i en utrymmesrads **•••**-meny markerar den
första synliga kopplade mätningen och zoomar till den.

### Skapa rum från rumstexten

Mätningar bär redan ett rumsnamn. I **Utrymmen**-panelens vänsterpanel skapar
**Skapa rum från rumstexten** ett uppmätt rum per unikt rumsnamn och rapporterar
hur många namn som redan hade ett rum. Den länkar aldrig en mätning: länka dem
själv så ingen area visas utan en avsiktlig åtgärd.

### Ta bort ett utrymme

Att ta bort ett utrymme frågar först och namnger hur många mätningar som är
kopplade. Bekräfta och mätningarna kopplas bort men tas **inte** bort;
utrymmet och dess anpassade fältvärden tas bort. Ett klick är ett
ångrasteg. Ett utrymme som fortfarande har underordnade utrymmen behålls
tills du flyttar eller tar bort de barnen först.

Ett duplicerat rumsnummer under samma överordnade är en varning, inte ett
fel. Att ta bort en sida behåller dess utrymmen och rensar endast deras
sidlänk, vilket rapporteras efter borttagningen.

### Anpassade fält för utrymmen

Fält som skapats med omfattningen **Utrymme** i
**Mängdningsarbetsyta → Definitioner → Fält** visas i utrymmesformuläret.
Värden sparas med utrymmet i ett ångrasteg.

## Verktygslådan

**Visa → Verktygslådan…** eller `Ctrl/Cmd+Alt+T` öppnar Verktygslådan som en
dockad vänsterpanel med en egen ikon högst upp i verktygsfältet. Egna
verktygsset visas som en ikonrad; varje ruta har ett litet typmärke för
mätning, räkning, symbol, stämpel, text, form, mall, bild, SVG,
fältuppsättning eller urval.

- **Projektet** och **Den här datorn** är två källor under den synliga etiketten
  **Verktyg från:** och minst en källa är alltid aktiv: att försöka slå av den
  sista behåller den aktiv och aviserar att minst en källa måste vara vald.
  Sökfältet **Sök namn eller tagg…** filtrerar direkt under. Projektets set
  ligger i projektfilen (schema 34) och följer med projektet och paketet; datorns
  set ligger i ett lokalt bibliotek utanför projektet (högst 100 set; lagrings-
  och gränsfel rapporteras i stället för att tyst tappas). Projektet fungerar
  utan det lokala biblioteket. Det lokala biblioteket lagras i en separat lokal
  databas utanför varje projekt och befintliga set flyttas dit automatiskt.
  **Hantera Verktygslådan → Lagring** visar lagringsläget som en statuspill
  (inklusive äldre fallback eller otillgängligt läge), budgetkorten
  **Den här datorns bibliotek**, **Projektets resurser** och **Miniatyrcache**
  med sina bytetotaler och gränser, **Rensa miniatyrcachen…**, en tabell med
  setens resursstorlek sorterad störst först samt en sammanfattning av
  oanvända resurser med **Rensa oanvända bildresurser…**, som bara tar bort
  lokala resurser och miniatyrer utan referenser efter en bekräftelse som
  namnger antal och storlek. Att rensa miniatyrcachen påverkar inga verktyg
  eller lagrade bilder. Refererade resurser och projektets resurser tas aldrig
  bort automatiskt.
- **Egna set.** Setraden visar **Favoriter** och **Senaste**, sedan dina
  projekt- och datorset och **+ Nytt verktygsset**; ditt första egna set väljs
  som standard, eller panelen erbjuder att skapa ett när inget finns. **+ Nytt
  verktygsset** skapar ett set med namn, ikon, valfri färgruta (eller **Ingen
  färg**), taggar och beskrivning. Redigera, duplicera och ta bort från setmenyn; borttagning
  bekräftar ägare, antal verktyg och bilder och rör aldrig den andra källan.
  Ordna med `Alt+Upp`/`Alt+Ner` eller dra en ruta till ett annat set i samma
  källa.
- **Hantera verktygslådan.** Kugghjulet i panelen öppnar den breda flyttbara
  arbetsdialogen **Hantera verktygslådan** med den gemensamma V5-dialogramen
  (verktygslådeikon, titel, underrubrik och stängknapp) och bara **Importera
  set…** och **Stäng** i sidfoten, samt de översta flikarna **Bibliotek**,
  **Importera & exportera**, **Projektpaket**, **Lagring** och **Hjälp**;
  **Visa → Verktygslådan…** eller `Ctrl/Cmd+Alt+T` växlar den dockade panelen.
  Biblioteksfliken visar alltid båda hemmen i filträdet till vänster med en
  uppfällningspil till höger per set (set utan undergrupper saknar pil),
  expanderbara **undergrupper** med antal och raden **Utan underkategori**, en
  verktygsrad (sökning med `/`, typ, favoriter, galleri/tabell och sortering),
  portföljkort eller en grupperad tabell med undergruppsval direkt i raden och
  en inspektör för ett verktyg, en markering (kryssruta/Skift-intervall och en
  ledrad) eller en kompakt setöversikt. Skapa, byt namn på, ordna och ta bort
  undergrupper via **Lägg till**, setmenyn, snabbåtgärderna eller vyn för ett
  tomt set; borttagning lämnar alltid verktygen kvar i setet under **Utan
  underkategori**. Dra kort och rader till set, undergruppsrader, grupprubriker
  eller andra kort (före, i målets undergrupp); en flytande ledtråd säger
  **Flytta** inom samma hem eller **Kopiera** mellan hem, och varje dragåtgärd
  har också en meny- eller knappväg – till exempel **Flytta före…** i
  kortmenyn, inspektören eller massåtgärdsraden som lägger ett eller flera
  verktyg före ett annat verktyg och flyttar dem till dess undergrupp. Tomma
  set visar en släppzon, gränsnotering, fil- och urvalsåtgärder samt tomma
  undergruppschips som tar emot släppta filer eller öppnar filväljaren för
  den undergruppen; fliken **Hjälp** förklarar strukturen (Hem → Set →
  Undergrupper → Verktyg), kopieringsreglerna för två hem, undergrupper,
  verktygstyper och lägen, filgränser med rå SVG-fallback,
  import-/export-/paket-/lagringsbudgetar samt tangentbord och alternativa
  vägar, medan kontextuella `?` förklarar begrepp på plats. Projektändringar
  är ett ångra-steg per massåtgärd; lokala skrivningar sparas direkt.
- **Mängdmallar som verktyg.** Verktygslådan har ingen fäst mallkollektion. I
  **Spara som mall…** (i arbetsytans **Mängdscheman**, under **Fler åtgärder**)
  markerar du **Lägg även till som verktyg i Verktygslådan** och
  väljer ett kompatibelt set: projektmål erbjuder projektets set, biblioteksmål
  erbjuder datorns set och **Båda** erbjuder båda. Spårningen lagrar mallen i
  målet och lägger till en mallreferensruta (endast id och ägare, ingen kopia av
  ögonblicksbilden) med mallens namn; rutan behåller namnet om mallen byter namn
  senare. En projektmall och dess projekt-set-ruta är ett ångrasteg; skrivningar
  till mallbiblioteket och datorns set sker app-lokalt utanför projektets
  historik. Att klicka på rutan öppnar guiden **Nytt mängdjobb** med mallen
  förvald. Referenser hoppas över vid kopiering och export med en upplysning och
  rapporteras av projektdiagnostiken när mallen saknas.
- **Spara som verktyg…** finns i Egenskaper, högerklicksmenyn och panelen. Välj
  **Egenskaper** eller **Kopia**, set och hem (eller båda) och en valfri
  lokaliserad tokenmall. En Kopia lagrar en ögonblicksbild; att redigera ett
  placerat objekt ändrar aldrig verktyget och tvärtom. **Uppdatera verktyg från
  urval…** är alltid uttryckligt och bekräftat.
- Klicka en ruta för att aktivera verktyget, eller dra rutan till ritningen:
  Kopia placerar en oberoende kopia vid den fästa släppunkten och Egenskaper
  aktiveras för nästa ritning. Egenskaper använder normal
  spökförhandsvisning, fästning och mållager; Kopia visar en spökbild och
  placerar en oberoende kopia vid den fästa punkten. **Repeat** håller verktyget
  aktiverat och `Esc` avbryter. Ändringar i kontextraden medan verktyget är
  aktiverat är tillfälliga överstyrningar för nästa placering: en markör visar
  antalet, det tillfälliga användarvärdet kan ändras intill den och
  **Återställ överstyrningar** återställer verktygets inställningar utan att
  ändra det sparade verktyget. **Lägg i set…** kopierar verktyget till ett
  annat eget set.
- **Kopiera till Den här datorn…** / **Kopiera till Projektet…** skapar alltid
  en oberoende kopia med nytt id och `copiedFrom`; originalet ligger kvar
  ("Kopia skapas – originalet ligger kvar i …"). Konflikter i målhemmet erbjuder
  **Skapa kopia** med numrerat suffix, **Ersätt** eller **Hoppa över**.
  **Uppdatera kopia från original…** och **Ersätt med…** visar en förhandsvisning
  av tillagda, ändrade och borttagna verktyg före skrivning.
- Text- och stämpelverktyg kan använda kanoniska `{user}`, `{date}` och `{time}`
  (visas som `{användare}`, `{datum}` och `{tid}` på svenska). De löses vid
  placering till vanlig redigerbar text; **Uppdatera dynamiska värden…** visar
  gammal och ny text innan den tillämpas. Ett frivilligt lokalt visningsnamn
  ställs in under **Inställningar → Allmänt** och läses aldrig från OS-kontot.
- **Bildverktyg.** En PNG/JPEG-dekal kan ligga i vilket eget set som helst som
  ett bildverktyg i kopialäge (ingen separat bildkategori i railen). Skapa ett
  genom att markera ett bildobjekt och välja **Spara som bildverktyg…** i
  Egenskaper eller högerklicksmenyn (Projektet, Den här datorn eller Båda),
  med **Lägg till bildverktyg…** i setets huvud eller meny, eller genom att
  släppa PNG/JPEG-filer på en setikon eller setvyn; släpp- och väljarlistorna
  visar varje fil och orsaken till en avvisning. Intaget återanvänder
  bildimportens gränser (20 MB, 4000 px längsta sida, proportionell
  nedskalning), hashar de slutliga lagrade bytena med SHA-256 och
  deduplicerar mot projektets resurser och datorns resurslager utan att ändra
  källfilen. Rutorna visar typmärket och en cachad miniatyr; en saknad resurs
  markeras i stället för att ritas som svart. Placering följer pekaren med en
  bildspökbild, fästning och Repeat och lägger in ett vanligt inbäddat
  bildobjekt i ett ångrasteg; tillfälliga överstyrningar för rotation,
  opacitet, bakgrunds-/annoteringsläge och storlek i pt återställs efter
  placeringen och skrivs aldrig tillbaka till verktyget. Placerade bilder
  flyttas, skalas och roteras som vanliga bildobjekt och följer samma regler
  för synlighet, lagerordning och låsning på ritduken, PNG-kompositionen och
  PDF-exporten. För stora bilder, ett otillgängligt datorbibliotek eller ett
  set över budget avvisas med orsaken; bildverktyg saknar beskärning och
  filter, och urvalsverktyg kommer i en senare fas.
- **SVG-verktyg.** Sanerad SVG-grafik kan ligga i vilket eget set som helst som
  ett SVG-verktyg i kopialäge, endast på ritlager (inget bakgrundsläge och
  ingen separat knapp i verktygsfältet). Skapa ett med **Lägg till
  SVG-verktyg…** i setets huvud eller meny, genom att släppa `.svg`-filer på en
  setikon eller setvyn, eller genom att markera ett placerat SVG-objekt och
  välja **Spara som SVG-verktyg…**. Resultatdialogen visar varje fil med en
  förhandsvisning av den sanerade grafiken och en tydlig orsak till varje
  avvisning. Importen använder strikt XML-tolkning och en allowlist:
  grundformer (`rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`),
  `path`, `g`, transformeringar och säkra presentations- och
  `style`-attribut normaliseras till schema 32-grafik; XML-prolog, kommentarer,
  exakt standard-DOCTYPE för SVG 1.1 PUBLIC (aldrig hämtad eller upplöst),
  `title`, `desc`, `metadata`, tomma eller enbart redigeringsmetadata-`defs`
  (till exempel endast genomsökta `<inkscape:perspective>`), ofarlig
  redigeringsmetadata från Inkscape/Sodipodi (namnrymdsattribut inklusive den
  äldre Sodipodi-URI:n, `<sodipodi:namedview>` och genomsökta
  `<inkscape:perspective>`), `xml:space` `default`/`preserve`, rotattributen
  `x`/`y`, `version` `1.0`/`1.1`/`1.2`/`1`, `zoomAndPan`
  `magnify`/`disable` och standardvärdet `preserveAspectRatio="xMidYMid meet"`
  ignoreras eller valideras enligt dokumentationen; `display:inline` är en
  no-op och `display:none` utelämnar elementet och dess delträd efter
  genomsökningen efter förbjudet innehåll; `clip-path="none"` är en validerad
  no-op och lokala `clip-path="url(#id)"`-referenser löses mot normaliserade
  klippdefinitioner, ritas med äkta vektorklippning och saknad, tom eller
  ogiltig klippdata ritar ingenting. Säkra `color`/`currentColor`-värden löses
  in i den normaliserade fyllningen/linjen och `enable-background` godtas som
  en validerad no-op.
  Ofarliga standard- och tipsstilsegenskaper – `overflow:visible`,
  `visibility:visible`, säkra `shape-rendering`/`text-rendering`/
  `image-rendering`-nyckelord, `-inkscape-stroke:none`, `marker*:none`,
  `vector-effect:none`, avgränsad positiv `stroke-miterlimit` (standard `4`),
  avgränsad enhetslös `stroke-dashoffset` (standard `0`), `paint-order`
  (`normal` eller unika kombinationer av nyckelorden `fill`/`stroke`/`markers`),
  `clip-rule` (`nonzero`/`evenodd`) samt avgränsade säkra tecken- och
  textdeklarationer (utan effekt eftersom `<text>` fortfarande avvisas) –
  valideras och ignoreras utan att sparas, utom att `clip-rule` på former inuti
  en `clipPath` behålls i den normaliserade klippdatan. Exakta standardvärden är no-ops;
  icke-standardvärden för `stroke-miterlimit`/`stroke-dashoffset` och
  `paint-order` valideras och ignoreras (renderaren behåller sitt befintliga
  skarv-, streckförskjutnings- och fyll-sedan-linjebeteende), och `clip-rule`
  behålls på former inuti en `clipPath` och förblir en utan-effekt-hint på
  vanliga former. Fysiska rotmått `width`/`height` med `viewBox` ignoreras
  säkert; utan `viewBox` räknas absoluta enheter (`px`, `mm`, `cm`, `pt`,
  `pc`, `in`) om till px vid 96 DPI medan procent och relativa enheter avvisas.
  `stroke-width` godtar enhetslösa värden, `px` och absoluta enheter (`mm`,
  `cm`, `pt`, `pc`, `in`) som räknas om till användarenheter vid 96 DPI medan
  procent och relativa enheter avvisas; `rgb()`/`rgba()` godtar tre
  procentkanaler 0–100 % liksom tre heltalskanaler.
  Skript, händelseattribut, `foreignObject`, `image`, alla `href`/`xlink:href`,
  `use`/`symbol`/`defs` med icke-klipp-/icke-redigeringsinnehåll, andra DOCTYPE:er/inre
  delmängder/entiteter, okända eller fientliga namnrymder, obundna prefix,
  `xml:base`, andra `display`-värden och `clip-path`-värden som inte är
  `none`, lokala eller välformade, felaktiga, utanför
  gränserna, enhetssuffixade eller icke-finita `stroke-miterlimit`/
  `stroke-dashoffset`-värden, dubblerade eller okända `paint-order`-nyckelord,
  okända `clip-rule`-värden, `url()`-markörer, okända
  stilegenskaper, CSS `@import`/`url()` (varje rå stildeklaration valideras innan
  överlagring och `url()` i ignorerade metadata-/redigeringsattribut avvisas
  även för lokala clip-path-URL:er), externa typsnitt, animationer,
  `<text>`, gradienter, filter, masker och andra ej stödda element avvisas med
  egen orsak. Lokala `<clipPath>`-definitioner stöds bara i `<defs>` med
  `clipPathUnits` utelämnat eller `userSpaceOnUse`; deras säkra former/grupper/
  transformeringar och ärvda `clip-rule` plattas ut deterministiskt i
  dokumentordning till schema 32-klippdata. `objectBoundingBox` eller okända
  enheter, saknade eller dubblerade id:n, okända, cykliska, nästlade eller
  externa referenser samt `<use>`/text/gradient/filter/mask/style/skript/
  okända barn inuti en `clipPath` avvisas uttryckligen. En `<clipPath>` kan
  bara omfatta en geometrisk form (grupper runt en enda form är tillåtna);
  flera klippformer avvisas. Klippdatan ritas med äkta vektorklippning på
  ritduk, PNG-komposition, miniatyrer, spökförhandsvisning och PDF; `<mask>`
  stöds fortfarande inte och skjuts upp till backlogg
  [#602](https://github.com/MajorJohnDoe/gridscalr/issues/602).
  Felaktig XML och gränserna (2 MiB rå/normaliserad, 4 000 element,
  djup 32, 100 000 path-punkter) avvisas också. Normaliserad grafik hashas med SHA-256
  och dedupliceras mot projektets resurser och datorns resurslager; källfilen
  läses en gång och ändras, refereras eller lagras aldrig. Rutorna visar ett
  SVG-märke och en miniatyr skapad från den sanerade grafiken. Placering visar
  en vektorspökbild med fästning och Repeat och skapar ett vanligt
  annoteringsbildobjekt i ett ångrasteg; tillfälliga överstyrningar för
  rotation, opacitet och storlek i pt återställs efter placeringen, och det
  placerade objektet flyttas, skalas, roteras, låses och döljs som vanligt.
  Ritduken, PNG-kompositionen och PDF-exporten ritar äkta vektorgeometri
  (aldrig en inbäddad rasterbild), och en saknad eller ogiltig resurs ritar
  ingenting i stället för svart. Att redigera en placerad SVG ändrar aldrig
  verktyget och att uppdatera verktyget ändrar aldrig placerade objekt.
- **Rå SVG-fallback.** När den strikta saneringen avvisar en `.svg`-fil visar
  resultatdialogen fortfarande den specifika orsaken och, i skrivbordsappen, en
  åtgärd per fil: **Använd rå rasterfallback…**; accepterade SVG-filer behåller
  exakt den normaliserade vektorvägen och ingenting faller tillbaka automatiskt.
  När du väljer åtgärden öppnas en bekräftelse som listar exakt vilka filer som
  konverteras och förklarar att de ursprungliga källbyten (högst 2 MiB) lagras
  innehållsadresserat i valda projektet eller datorbiblioteket, att renderingen
  bara använder skrivbordsappens inbyggda renderare och medföljande typsnittet
  Liberation Sans, att skript, `foreignObject`, externa referenser och ej stödda
  eller för stora konstruktioner (inklusive `feTurbulence`, för stora filter,
  mönster eller isolering samt kloning av inbäddade bilder) avvisas, att saknade
  eller ogiltiga färger faller tillbaka på objektets eller lagrets färg medan
  angivna färger inklusive svart behålls, och att resultatet är raster i
  kvantiserade storlekar (upp till 4096 px och 16 megapixlar) i stället för
  skalbar vektor: PDF-exporten bäddar in en rasterbild på upp till 300 DPI och
  webbläsarförhandsvisningen kan varken visa eller exportera den. Bekräftelse
  kör den inbyggda `svg_inspect_raw`-kontrollen och renderar 256 px-förhandsvisningen
  med den inbyggda renderaren innan något skrivs; en renderingsavvisning eller
  timeout visar den lokaliserade orsaken och skapar inget objekt, inget verktyg
  och inget ångrasteg, och **Avbryt**, Escape eller stängning av dialogen medan
  kontrollen pågår lagrar ingenting. Resultatraden och förhandsvisningen visas
  först när den rasterförhandsvisningen har renderats. I webbläsarförhandsvisningen är
  åtgärden avaktiverad med en synlig förklaring att den inbyggda renderaren bara
  finns i skrivbordsappen, medan stödda vektor-SVG:er fortfarande importeras
  normalt. Bekräftade rå SVG-fallbackverktyg har ett tydligt **Rå**-märke och en
  verktygstips på rutan, en inbyggd rasterminiatyr och befintlig
  kopieringsplacering, tillfälliga överstyrningar för rotation/opacitet/storlek,
  regler för dolda/låsta/skrivskyddade lägen och ritlagerobjektsbeteende;
  identiska råa källbyten dedupliceras med hash. Ett placerat rått SVG-objekt kan
  sparas med **Spara som rå SVG-verktyg…** (Projektet, Den här datorn eller
  Båda) och uppdateras med **Uppdatera verktyg från urval…** som andra
  SVG-verktyg; verktyg kopieras mellan hem, följer med i `.gridscalr-tools`
  version 2 och projektpaket och städas med de befintliga resursbudgetarna. Rå
  markup skickas aldrig till webbläsargränssnittet, DOM eller ett bildelement;
  fullständiga gränser och reproducerbarhetsanteckningar finns i
  [Kända begränsningar](limitations.md). Källfilen läses en gång och ändras eller
  refereras aldrig.
- **Fältuppsättningsverktyg.** En sparad projektfältuppsättning kan ligga i
  vilket eget set som helst som ett fältuppsättningsverktyg i tillämpningsläge
  (ingen separat kategori i verktygsfältet). Spara ett med **Spara som
  fältuppsättningsverktyg…** på en rad i **Mängdningsarbetsyta → Definitioner →
  Fält** eller i fältredigeraren, eller med **Lägg till fältuppsättningsverktyg…** i
  ett sets huvud eller meny: välj projektets fältuppsättning, namnge verktyget,
  välj ett befintligt eget set eller skapa ett nytt och välj **Projektet**,
  **Den här datorn** eller **Båda**. Verktyget lagrar en värdeögonblicksbild av
  fältuppsättningen, dess fältdefinitioner, alternativ, gäller-regler och
  standardvärden; senare ändringar i projektet ändrar aldrig det sparade
  verktyget, att redigera verktyget ändrar aldrig projektets definitioner eller
  värden, och de två hemmen håller oberoende kopior. Sparning till projektet är
  ett ångra-steg; en session med endast visning kan bara spara på **Den här
  datorn**. Ett klick på rutan öppnar en konfliktförhandsvisning som inte
  ändrar något förrän **Tillämpa** bekräftas. Den listar vad som skapas eller
  återanvänds och visar ett svar per konflikt — **Använd befintligt** behåller
  projektets fält eller fältuppsättning helt oförändrat, medan **Skapa nytt**
  lägger till en kopia med nytt id och unikt namn och nyckel. **Tillämpa** är
  inaktiverat tills varje konflikt är besvarad; referenser i gäller-regler till
  saknade kategorier eller antalstyper, en ogiltig ögonblicksbild och
  projektets gräns på 500 fält förklaras och blockerar tillämpningen utan att
  mappa om eller tappa något. Tillämpningen skapar bara de bekräftade saknade
  fältdefinitionerna och fältuppsättningarna i ett ångra-steg, skriver aldrig
  anpassade värden på objekt eller utrymmen, byter aldrig typ eller etikett på
  ett befintligt fält och fyller aldrig i fältuppsättningens standardvärden på
  befintliga objekt. Att tillämpa samma verktyg igen återanvänder matchande
  definitioner och ändrar ingenting. Fältuppsättningsverktyg följer med i
  `.gridscalr-tools` version 1 (eller version 2 blandat med bild- eller
  SVG-resurser) och i projektpaket.
- **Urvalsverktyg.** Markera två eller flera objekt på en sida och en
  lagertyp (mätningar eller ritobjekt) och välj **Spara som urvalsverktyg…** i
  urvalets högerklicksmeny eller i Egenskaper för flera markerade objekt. Ge
  verktyget ett namn, välj ett eget set eller skapa ett nytt och välj
  **Projektet**, **Den här datorn** eller **Båda**; sparningen till projektet är
  ett ångra-steg, sparningen till datorn en app-lokal skrivning och båda hemmen
  får oberoende kopior. Dialogen visar objekttyper, antal och lagertyp och
  beskriver vad som fångas. Blandade mätnings-/ritobjekt, urval över flera
  sidor, placerade mängdtabeller, dolda objekt och saknade resurser avvisas med
  en förklaring; spara varje lagertyp som ett eget urvalsverktyg. Låsta
  källobjekt sparas som olåsta kopior, och senare ändringar av källan eller
  verktyget påverkar aldrig varandra. Ögonblicksbilden lagrar inbördes
  placering, stilar, text och textspann, rotation, kategori-/rums-/antalstyp-
  referenser, etiketter, dynamiska textmallar och innehållshashar för bild- och
  SVG-objekt — aldrig objekt-id:n, sid-id:n, tidsstämplar eller resursdata. Ett
  klick på rutan aktiverar en spökbild av kompositionen som följer pekaren med
  fästning och Repeat; ett klick eller släpp på ritningen placerar alla objekt
  med nya id:n i det aktiva eller skapade lagret av kompositionens sort i ett
  ångra-steg, registrerar eller återanvänder refererade projektresurser i samma
  steg, löser kategorier, antalstyper, mål sidans skala och dynamiska värden,
  och vägrar låsta eller dolda mållager, skrivskyddade sessioner och saknade
  resurser. SVG-objekt förblir endast annoteringsritobjekt och rasterbilder
  placeras som annoteringsritobjekt. Alla placerade objekt markeras tillsammans
  som en vanlig flermarkering (gruppruta, hörnhandtag för skalning och
  gruppflytt) och löses upp när du markerar ett objekt, klickar någon
  annanstans eller rensar markeringen. Urvalsverktyg följer med i
  `.gridscalr-tools` version 1 (eller version 2 med bild-/SVG-resurser) och i
  projektpaket.
- **Export, import och paket.** Fliken **Importera & exportera** har ett kort
  för **Importera verktygsset** med en släppzon (**Släpp en .gridscalr-tools-fil
  här** eller klicka för att välja en), en väljare **Skapa kopian i** för
  **Projektet** eller **Den här datorn** (Projektet är avaktiverat i en
  skrivskyddad session) och en konfliktnotering; kontrollsumman och eventuella
  överhoppade mallreferenser visas innan du bekräftar, och en namnkollision
  erbjuder **Skapa kopia** med ett siffertillägg som `Namn (2)`, **Ersätt**
  eller **Hoppa över**. Ovälkomna filtyper, filer över 20 MB och oläsbara
  filer avvisas med en orsak innan något skrivs. Tabellen **Exportera set**
  listar varje set med hem, verktygsantal och ungefärlig storlek plus
  **Exportera…** för en `.gridscalr-tools`-fil med kontrollsumma som lämnar
  setet och dess hem oförändrade. Samma åtgärder finns som **Exportera set…**
  och **Importera set…** i setmenyn och sidfoten; ett set med bild- eller
  SVG-resurser skrivs som formatversion 2 med resurserna en gång. Projektpaket
  innehåller alltid projektets set och resurser; lokala set är opt-in avstängt
  som standard med namn, antal verktyg/undergrupper och storlek, och mottagaren
  får välja per set: datorbibliotek, behåll i projektet eller hoppa över.
  Fliken **Projektpaket** i Hantera verktygslådan visar projektets set under
  **Följer alltid med** och lokala set som opt-in med verkliga verktygs- och
  undergruppsantal samt ungefärlig storlek, utan eget urvalstillstånd;
  **Skapa projektpaket…** öppnar samma paketdialog som **Arkiv → Skicka &
  dela → Dela projektpaket…** när ett projekt är öppet i skrivbordsappen, som
  förblir den enda platsen för att välja lokala set. I övriga fall förklarar
  fliken kravet på skrivbordsapp och öppet projekt samt menyvägen i stället för
  att erbjuda åtgärden. Paketdialogen varnar över 100 MiB totalt eller 50 MiB
  per valt lokalt set. Fältuppsättningsverktyg och urvalsverktyg följer med i
  respektive formatversion; urvalsverktyg tar med sina bild- och SVG-resurser i
  version 2.

![Arbetsdialogen Hantera verktygslådan på fliken Bibliotek med båda hemmen och ett set i filträdet, portföljkort för bild-, SVG- och urvalsverktyg samt inspektören](screenshots/tool-chest-manager.png)

### Var hittar jag SVG-verktyg?

GridScalr innehåller inget externt SVG-bibliotek och gör inga nätverksanrop eller automatiska nedladdningar. Vanliga källor till lokalt sparad SVG-grafik är:

- Wikimedia Commons, som innehåller många filer för säkerhetsskyltar och symboler med fri licens eller allmän egendom, bland annat filer kopplade till ISO 7010;
- standardiseringsorganisationer och myndigheter som publicerar information om säkerhetsskyltar och symboler;
- leverantörer och tillverkare som tillhandahåller produktsymboler till sina kunder; och
- din egen vektorgrafik exporterad från ett rit- eller designprogram.

Ladda själv ned `.svg`-filen, kontrollera licensen och användarrättigheterna för ditt ändamål och importera den sedan med **Lägg till SVG-verktyg…** eller genom att släppa den på ett set i Verktygslådan. GridScalr läser bara den lokala fil du väljer; appen hämtar inga filer och kontaktar inga webbplatser.

GridScalr paketerar inte externa bibliotek, har ingen anknytning till eller godkännande från Wikimedia, Wikipedia eller ISO och certifierar inte ISO-efterlevnad eller riktigheten i en tredjepartssymbol. Det inbyggda symbolbiblioteket består av GridScalrs egna tolkningar och är separat från SVG-verktyg. Du ansvarar för att kontrollera att symbolens betydelse, licens och användning passar ditt projekt.

## Mängdningsarbetsyta

**Mängdningsarbetsytan** (**Visa → Mängdningsarbetsyta**, `Ctrl+Alt+W`) är ett
helfönsterläge ovanpå ritningen. Det är inte en flyttbar dialog: använd
**Ritningen** i huvudet för att gå tillbaka. Huvudet visar projektets
underrubrik, en **Hjälp**-knapp och kugghjulet **Definitioner**; i ett smalare
fönster även panelknapparna för vänsterpanel och inspektör. Att öppna
arbetsytan skriver ingenting.

Arbetsytan har tre primära vyer — **Mängdscheman**, **Beställning** och
**Utrymmen** — plus **Definitioner** med tre avsnitt: **Objekt**, **Fält** och
**Nyckeltal**. Mängdscheman, mallar och placering finns under **Mängdscheman**;
det finns ingen separat Schema-flik. Varje begrepp har ett hem över samma
levande projektdata, så en ändring i en vy är ett ångrasteg överallt. Aktiv vy,
valt mängdschema och rad, filter, sökning, kolumn- och grupperingsöverstyrningar,
utökade grupper och scrollposition är bara sessionsdata: de återställs när
projektets identitet ändras och sparas aldrig i projektfilen. Att stänga och
öppna arbetsytan igen i samma projektsession återgår till den senast aktiva vyn
och avsnittet i **Definitioner**.

Arbetsytan anpassar sig efter fönstrets bredd. Vid 1440 px och bredare sitter
vänsterpanel, mitt och inspektör sida vid sida; från 1200 till 1439 px används
kompakta bredder för panelerna; under 1200 px blir vänsterpanel och inspektör
överläggspaneler som öppnas från knappar i huvudet, med en skuggridå,
fokusåtergång och mitten dold för hjälpmedel medan den täcks. Minsta
appfönster är 1040 × 680 px, och layouten får inte överflöda i sidled vid
minimifönstret eller vid 1920 × 1080.

De äldre menyvalen leder till samma fönster: **Visa → Mängdning –
inställningar…** öppnar **Definitioner → Objekt**, **Visa → Beställning…**
(`Ctrl+Alt+Q`) öppnar **Beställning**, **Visa → Utrymmen…** (`Ctrl+Alt+R`)
öppnar **Utrymmen** och **Visa → Öppna mängdytan…** öppnar den senast aktiva
vyn och avsnittet i **Definitioner** (precis som **Visa → Mängdningsarbetsyta**,
`Ctrl+Alt+W` och dockans **Öppna arbetsyta**).
`Ctrl+Alt+S` växlar fortfarande den kompakta dockan i ritningen. Åtgärden
**Redigera objekt ”…”** i Egenskaper öppnar **Definitioner → Objekt** på
motsvarande objekt. Länken **Mängdning – inställningar** i
**Projektinställningar → Visning** och kugghjulet i dockan öppnar **Definitioner
→ Objekt** utan mål. **Nyckeltal** nås från fliken **Definitioner** i arbetsytan,
inte via en djuplänk.

Nästlade redigerare är fortsatt de befintliga flyttbara, icke-modala dialogerna
ovanpå arbetsytan: mängdschemabyggaren, placering/radintervall, CSV-import,
mallguiden, spara som mall, fältredigeraren, spara fältuppsättningsverktyg och
objektets inline-redigerare ersätter inte arbetsytan och nollställer inte dess
valda vy eller rad. När en stängs återgår du till samma tillstånd efter att vyn
uppdaterats.

I en session med endast visning öppnas arbetsytan läsbar i stället för att
vägras. Banderollen och en notering i panelen anger orsaken (**Endast visning:
redigering är avstängd. Välj Ta över för att redigera i banderollen.**).
Redigeringskontroller är inaktiverade med den orsaken, medan navigering, hjälp,
sökning, filter, radval och scrollning fortsätter att fungera; skrivskyddade
exportregler är oförändrade.

### Definitioner

Öppna **Definitioner** från fliken eller kugghjulet och välj ett av tre avsnitt:

- **Objekt** – mätta objekt (kategorier) och räknade objekt (antalstyper) i en
  kanonisk tabell med sex kolumner: **Objekt**, **Typ**, **Enhet**,
  **Standard**, **Används av** och **Åtgärder**. De infogade tilläggs- och
  redigeringsraderna, ordnings- och borttagningsåtgärderna och den redigerbara
  standardraden för standardkategori, spill, avrundning och projektets enheter
  delas med resten av arbetsytan. Ett tomt mätt objekt tas bort direkt om det
  inte är standardkategorin, som frågar efter en ny standardkategori; ett
  använt frågar vart mätningarna ska flyttas. Ett räknat objekt flyttar sina
  räkningar till **Övrigt**, med en bekräftelse som namnger antalet när
  räkningar använder det. Båda behåller befintliga mängder och rensar
  mängdschemafilter, och kategoriborttagning uppdaterar standardkategorin och
  sparade markeringsvyer.
- **Fält** – mät- och utrymmesfälten med deras gäller-regler och
  fältuppsättningarna. **Hantera fält…** öppnar samma fältredigerare som
  inspektören använder, och varje fältuppsättningsrad erbjuder **Spara som
  fältuppsättningsverktyg…** för en ögonblicksbild i Verktygslådan.
- **Nyckeltal** – de fyra inbyggda nyckeltalen med synlighet och
  **Matas av**-källor, plus egna nyckeltal (se [Nyckeltal](#nyckeltal)). Arbetsytan
  upprepar inte KPI-korten: de synliga nyckeltalen visas i ritningens docka,
  och inställningarna här styr dem direkt.

Den gemensamma V5-tabellen scrollar kolumner i sidled inuti tabellen i ett
smalt fönster; **Åtgärder** står alltid sist på varje rad i stället för att
vara fäst, och **Nytt objekt** och tilläggsraden bryter ovanför tabellen när
det behövs.

## Mängdning och mängdscheman

**Visa → Mängdning** (`Ctrl+Alt+S`) växlar den kompakta **Mängdning**-dockan i
högerdockan, bredvid **Egenskaper** och **Projektinställningar**. Den är en
skrivskyddad förhandsvisning: nyckeltalen, en väljare för sparade scheman och
högst de första sex raderna (med noten **Visar … av …** när tabellen fortsätter),
plus **Öppna arbetsyta** och kugghjulet för Definitioner. Den har inga
skapa-, placera- eller exportåtgärder och inga filterchips. Dockan läser
projektet live och att öppna den skriver ingenting: ett mängdschema skapas bara
genom en uttrycklig åtgärd i arbetsytan. Se
[Mängdningsarbetsyta](#mängdningsarbetsyta).

### Mängdscheman

**Mängdscheman** är mängdschemats hem. Vänsterpanelen listar sparade scheman med
ett sökfält och **+ Nytt schema…**. Det valda schemat visar sin källmärkning,
radantal och sidfot; huvudåtgärderna är **Nytt mängdjobb…**, **Redigera
mängdschema…** och **Placera på ritning…**, och menyn **Fler åtgärder**
innehåller **Exportera CSV…**, **Importera CSV…**, **Duplicera schema**,
**Spara som mall…** och **Ta bort schema…**. **Underlag**-raden ovanför vyn
rapporterar areor som saknar utrymme, rum som saknar area, sidor utan skala och
rumsnamn utan utrymme; varje antal länkar till vyn eller filtret där det kan
åtgärdas.

Tabellens verktygsfält, radsökning, **Kolumner** och gruppering är bara
sessionens överstyrningar av det sparade schemat: **Rensa filter** återställer
dem till de sparade värdena. Beständiga ändringar sker bara i byggaren
**Redigera mängdschema…**; celler redigeras inte direkt i rutnätet. Ett schema
läser en källa (mätningar eller utrymmen).

- **Radens underlag.** Klicka, `Enter` eller `Space` på en rad för att markera
  den och visa **Radens underlag** i detaljinspektören: källa och
  kategori-/rum-/utrymmeskontext, ingående mätningar, separata rad- och
  schemauppsättningar av uteslutningar grupperade efter orsak samt
  utrymmesarean. Dubbelklicka en rad eller välj **Visa på ritningen** för att
  navigera till och visa den; en utrymmesrad öppnar sin första synliga kopplade
  mätning, eller sin sida när ingenting är kopplat.
- **Radens utrymmeslänk.** För en objektrad som motsvarar exakt en synlig,
  olåst areamätning erbjuder inspektören **Länka till utrymme…** eller **Byt
  utrymme…** och **Saknar utrymme** för att avlänka i ett ångrasteg.
  Grupperade, icke-mätnings-, dolda eller på annat sätt olösliga rader döljer
  eller inaktiverar åtgärden med orsaken; ritningsflödets
  flermarkeringsflöde i [Rum och utrymmen](#rum-och-utrymmen) finns kvar.
- Tabellen är virtualiserad: ett schema med tusentals rader scrollar utan att
  rendera varje rad.

### Förhandsvisning och live-tabeller

När projektet saknar sparat schema visar **Mängdscheman** den etiketterade vyn
**Förhandsgranskning – kan inte placeras**: en rad per mätkategori med
objektsantal, längd, nettoarea och enhet, och totaler för längd och area.
Förhandsvisningen kan inte placeras, redigeras eller exporteras som CSV. Den
erbjuder **Skapa mängdschema**, som lägger till standardmängdschemat, och
**Skapa mängdschema och placera…**, som lägger till det och öppnar
placeringsdialogen i samma ångrasteg. Att öppna vyn skapar aldrig ett schema.
Dockan visar samma inbyggda förhandsvisning utan skapaåtgärderna.

Ett sparat mängdschema visar sina egna kolumner, gruppering, sortering och
totaler; en total som blandar enheter visas separat för varje enhet, så en
längd och en area aldrig adderas till ett vilseledande tal. Dolda objekt och
dolda lager utesluts från varje tabell och nyckeltal, medan låsta objekt ingår.
Sidfoten noterar dolda objekt och tabellen varnar när den sparade definitionen
har ogiltiga referenser.

![Mängdschemavyn i Mängdningsarbetsytan med sparade mängdscheman och åtgärder i huvudet](screenshots/takeoff-settings-tables.png)

### Nyckeltal

De fyra inbyggda nyckeltalen är **Rum**, **Area**, **Väggar** och **Dörrar**.

- **Rum** räknar utrymmena av typen Rum. **Area** summerar deras härledda
  areor; ett rum utan användbar area namnges i nyckeltalets not och räknas inte
  som noll.
- **Väggar** summerar de synliga längdmätningar vars kategori matar
  nyckeltalet Väggar. **Dörrar** summerar delar per objekt för
  räkningsobjekt vars antalstyp matar nyckeltalet Dörrar.
- Nyckeltalkällor är explicita och härleds aldrig från ett namn. En saknad källa
  visar 0 med en not i stället för ett felaktigt tal.
- **Definitioner → Nyckeltal → Matas av** bockar för kategorierna som matar
  Väggar och antalstyperna som matar Dörrar; Rum och Area förklarar att de läser
  **Utrymmen** och erbjuder **Öppna Utrymmen**. Öppna **Definitioner →
  Nyckeltal** från arbetsytans flik eller kugghjul; dockans nyckeltal är bara
  visning och har ingen konfigureringsknapp.
- Dolda objekt och lager utesluts från varje nyckeltal och tabell; låsta objekt
  ingår. Väggmätningar utan sidskala namnges i nyckeltalets not.

![Avsnittet Nyckeltal i Mängdningsarbetsytans Definitioner med Vägg-kategorin som matar nyckeltalet Väggar och Dörr-antalstypen som matar nyckeltalet Dörrar](screenshots/takeoff-settings-cards.png)

**Definitioner → Nyckeltal** slår på eller av vart och ett av de fyra
nyckeltalen. Varje nytt projekt börjar med alla fyra synliga, och varje
omkopplare är ett ångrasteg.

**Egna nyckeltal.** I **Definitioner → Nyckeltal** skapar **Lägg till
nyckeltal…** ett nyckeltal med egen titel: välj **Typ** – **Kategori**,
**Antalstyp**, **Rum** eller **Rumsarea** – och för de två första det objekt som
nyckeltalet räknar. Nyckeltalet visas sedan efter de inbyggda nyckeltalen i
dockan, med egen omkopplare **Visa nyckeltal** och **Ta bort** (ett ångrasteg
vardera). Talet beräknas alltid från källan – en kategoris nettomängd i dess
naturenhet, en antalstyps räknade delar, rummens antal i registret eller summan
av härledda rumsareor – så det kan aldrig skrivas in eller skrivas över för
hand, och mätningar utanför mängdning räknas aldrig. Om källkategorin eller
antalstypen senare tas bort visar nyckeltalet 0 med en not i stället för ett
felaktigt tal. De inbyggda nyckeltalen behåller sina fasta titlar och formler;
bara deras synlighet och matar-källor kan ändras.

![Mängdningsdockan med nyckeltal, en väljare för mängdscheman och en kompakt skrivskyddad förhandsvisningstabell](screenshots/takeoff-tab.png)

**Spåra en beställningsmängd.** I **Beställning** markerar du en rad för att visa
**Radens underlag** i detaljinspektören. Radmarkeringen är bara sessionsdata
och skriver ingenting: den lägger inte till något ångrasteg och markerar inga
objekt på ritningen; använd **Visa på ritningen** och **Öppna i Egenskaper**
för att visa mätningen på ritningen eller öppna den i Egenskaper. Spårningen
visar uppdelningen för beställningsmängder (brutto − avdrag = netto, sedan
spill, sedan avrundning uppåt till beställningsmängden) och
**Inte räknat – varför** grupperat efter orsak: dolt, utanför mängdning,
utanför aktuella filter, saknad sidskala, klämt avdrag eller ingen källa
konfigurerad för ett nyckeltal. Gruppen utanför mängdning kan visas i
Markeringar eller läggas tillbaka i mängdning i ett ångrasteg (låsta objekt
hoppas över), och en filtrerad grupp erbjuder **Rensa filter**; övriga
grupper är bara förklaringar. Spårning ändrar aldrig vad som räknas.

### Börja ett mängdjobb från en mall

**Nytt mängdjobb…** i **Mängdscheman**-huvudet öppnar en guide i två steg. Steg 1 erbjuder tre färdiga mallar (**Dörrar & golv**, **Betong & schakt**, **El & uttag**), dina sparade mallar — märkta **I det här projektet** eller **Mallbiblioteket** — och **Tom start (som idag)**, som stänger guiden utan att ändra något. En projektmall med trasiga referenser markeras med en varning och kan raderas där (ett ångrasteg). Steg 2, **Dina saker**, visar exakt vad mallen kommer att skapa, återanvända eller uppdatera; där projektet redan har samma sak med annat innehåll väljer du **Föredra befintlig** eller **Skapa ny** per konflikt, och Starta förblir inaktiverad tills varje val är gjort. Steget erbjuder också kompakta valfria formulär för ett eget fält, en egen kategori och en egen antalstyp samt huvudkategorins spill, avrundningssteg och tabellbredd — allt valfritt, och ingenting skrivs förrän du trycker **Starta**. Starta tillämpar definitionerna, mängdinställningarna, nyckeltalskällorna och starttabellen som ett enda ångrasteg; att tillämpa en mall två gånger skapar inga dubbletter (inbyggda objekt som golvkategorin och dörrantalstypen återanvänds via stabil identitet, aldrig via namn). En mall är ett recept, aldrig ett lås: allt den skapar är vanliga definitioner som du kan döpa om eller ta bort efteråt.

Mallar sparas med **Spara som mall…** under **Fler åtgärder** i
**Mängdscheman**-huvudet: en ögonblicksbild av aktuella mängddefinitioner går
till det här projektet som standard, med enkel växel till det app-lokala
mallbiblioteket på den här datorn eller till båda — en mall med samma namn
ersätts bara efter uttrycklig bekräftelse. Markera **Lägg även till som verktyg
i Verktygslådan** för att lägga till en referensruta i ett kompatibelt set i
samma sparning. Från guiden kan du också exportera en mall som JSON-fil och
importera en till biblioteket, så en mall kan färdas mellan datorer utan
projektpaket.

### Skapa ett mängdschema

När ett projekt saknar mängdschema lägger **Skapa mängdschema** i
förhandsvisningen till **Standard**-mängdschemat. Det använder
mätkällan med en rad per objekt och kolumnerna **Objekt**, **Antal**,
**Enhet** och **Värde**, och det har inga filter. Det nya schemat markeras i
både dockan och arbetsytan, så **Placera på ritning…**, **Redigera
mängdschema…** och **Exportera CSV…** fungerar omedelbart, och **Importera
CSV…** följer den vanliga regeln en rad per objekt. Att skapa det är ett
ångrasteg. Standardschemat är ett vanligt mängdschema: byt namn på det, ändra
dess kolumner, filter, gruppering och totaler i byggaren som vilket annat som
helst.

![Den kompakta mängdningsdockan i GridScalr ovanpå ritningen utan sparade mängdscheman, med de fyra nyckeltalen och den inbyggda skrivskyddade förhandsvisningstabellen över synliga mätningar per kategori](screenshots/takeoff-preview.png)

![Vyn Mängdscheman i GridScalrs mängdningsarbetsyta med ett sparat mängdschema som listar en rad per objekt i kolumnerna Etikett, Kategori, Värde och Enhet, med schemats filter och inspektören Radens underlag](screenshots/takeoff-standard-table.png)

**Skapa mängdschema och placera…** skapar samma schema, markerar det och
öppnar placeringsdialogen. Om du bekräftar skrivs schemat och placeringen i
ett ångrasteg, och **Avbryt** skriver ingenting.

**+ Nytt schema…** i panelen Mängdscheman öppnar byggaren:

1. **Namnge** mängdschemat och välj **Källa**: mätningar eller utrymmen.
2. **Rader** är **En rad per objekt** eller **Grupperad**. Grupperad visar
   en rad per grupp med delsummor och är skrivskyddad för CSV; objektläget
   är rundvandringsläget.
3. **Kolumner** listar de inbyggda fälten och de anpassade fälten för
   källan. Lägg till en kolumn, dölj eller visa den, ge den din egen
   rubriketikett, och dra greppet eller använd pilknapparna för att ändra
   ordning. Infogningslinjen markerar platsen kolumnen ska ta och den dragna
   raden hålls synligt, exakt som i Sidor och Lager. En anpassad kolumn
   behåller det typade värdet, till exempel alternativetiketten för ett
   valfält.
4. **Gruppera efter** väljer ett fält. **Sortering** lägger till ett eller
   flera fält med stigande eller fallande riktning. **Totaler** lägger till
   en summa, ett antal, ett medelvärde, ett minimum eller ett maximum för
   ett fält. En total ritas under sin egen kolumn. En total vars fält saknar
   synlig kolumn visas i en fotrad under tabellen, till exempel
   `Värde (Summa): 12,5`, så det beräknade talet aldrig går förlorat och
   aldrig räknas om.
5. **Filter** avgränsar efter sida, kategori, antalstyp, objekttyp och
   utrymme, och efter ett anpassat fält med är lika med, innehåller, är tom
   eller är inte tom. Det anpassade värdet använder fältets egen typade
   kontroll, så ett ogiltigt tal, datum eller alternativ rapporteras innan
   det lagras.
6. **Förhandsgranskningen** visar de första 20 visade raderna och de
   verkliga totalerna över varje filtrerad rad.

**Spara** är den enda primära åtgärden i byggarens huvud, bredvid
stängkontrollen, så sparande aldrig kräver scroll; **Duplicera** och
**Ta bort** ligger i huvudets meny **Fler åtgärder**. Rubrikytan visar om
utkastet är sparat eller har osparade ändringar. **Spara**
skriver definitionen i ett ångrasteg och behåller fönstret öppet på samma
utkast: ritningen bakom fönstret förblir synlig, namnet projektet lagrat är
namnet fältet visar, och ett nytt schema antar sin nya identitet, så nästa
**Spara** uppdaterar det i stället för att lägga till ett andra. **Duplicera**
lägger till en kopia med nästa lediga namn och behåller dig i det ursprungliga
schemat, så ett klick är en kopia och ett ångra tar bort exakt den kopian.
**Ta bort** frågar om bekräftelse, och ett mängdschema som placerats på en
ritning tas inte bort förrän dess placerade tabell har tagits bort; fönstret
stängs eftersom schemat är borta. Om schemat ändrades eller försvann bakom
det öppna fönstret förklarar bekräftelsen varför och tar bort ingenting.

![Byggare för mängdschema med namn, källa, kolumner, gruppering, totaler och en live-förhandsvisning](screenshots/schedule-builder.png)

En kolumn, grupp, sortering eller total som inte längre kan lösas upp
förblir synlig som **Okänt fält** i byggaren och panelen rapporterar det i
stället för att dölja kolumnen. Ett filter som pekar på en borttagen sida,
kategori, antalstyp eller utrymme rapporteras på samma sätt. Ett filter som
inte gäller för utrymmeskällan namnges som otillämpligt och ignoreras.

### Placera ett mängdschema på ritningen

Markera ett sparat mängdschema i arbetsytans **Mängdscheman** (eller i dockans
väljare) och välj **Placera på ritning…** i Mängdscheman-huvudet. Dialogen
frågar efter **Sida**, tabellens
**Bredd** i millimeter, en valfri **Första rad** och **Antal rader** (eller
**Alla rader**), och om rubrikraden och totalerna ska visas. Tabellen hamnar
nära sidans övre vänstra hörn; en andra placering förskjuts så att två
tabeller aldrig staplas exakt.

En placerad tabell är ett vanligt ritningsobjekt:

![Ett live-mängdschema placerat på en våningsplan och markerat, med dess radintervall och totaler i Egenskaper](screenshots/placed-table.png)

- Dra den för att flytta, dra ett hörnhandtag för att ändra storlek på
  rutan, eller använd rotationshandtaget ovanför den. Tabellen behåller sin
  rotation när den ändrar storlek.
- Markera den för att redigera **Visa rubrikraden**, **Visa totalsumma** och
  radintervallet i Egenskaper, eller välj **Redigera mängdschema…** och
  **Byt radintervall…** i kontextmenyn. Om du dubbelklickar på tabellen
  öppnas mängdschemabyggaren.
- Dölj eller lås den som vilket annat objekt som helst. En dold tabell
  ritas, träfftestas eller exporteras inte; en låst tabell förblir synlig
  och exporterbar men kan inte flyttas, ändra storlek, roteras, redigeras
  eller tas bort. Ett dolt eller låst lager tillämpar samma regler.
- Den sitter på ett ritlager. Om det aktiva lagret är ett mätlager väljer
  GridScalr ett befintligt ritlager eller skapar ett med namnet
  **Mängdscheman**.

Tabellen läses som ett tryckt blad snarare än en markering: ett grått
rubrikband, subtila alternerande radband, ett bandat grupphuvud med en
linje ovanför när mängdschemat grupperar sina rader, en separerad
delsummarad per grupp och en mörk sluttotalrad. Tal är högerjusterade och
text vänsterjusterad, rubriker, grupper, delsummor och sluttotalen är feta,
och cellutfyllnad och linjevikt är samma på varje rad. Bladet under är vitt
i varje tema, så tabellen behåller samma ljusa papper och mörka bläck i
varje tema; endast den neutrala tonen, linjerna och rubrikens accent följer
den valda paletten. Ritnings-PDF-exporten ritar samma band, linjer och text.

Tabellen är en live-vy över mängdschemats definition: en mätning, rumsarea,
anpassat värde eller mängdschemaredigering ändrar den ritade tabellen
omedelbart. Ingenting kopieras på objektet. Ett mängdschema som togs bort
utanför gränssnittet ritas som en namngiven platshållare och rapporteras av
**Arkiv → Underhåll → Projektdiagnostik…**.

Radintervallet håller en lång tabell förutsägbar. När vissa rader inte får
plats i rutan eller det valda intervallet stannar före sista raden varnar
Egenskaper och erbjuder **Fortsätt på ny tabell**, som placerar de
återstående raderna direkt nedanför med samma bredd, kolumner och totaler.
Tabellen krymper aldrig under sin minsta typsnittsstorlek och klipper aldrig
tyst: lång celltext förkortas med en ellips, och rader som inte får plats
vid minsta storlek rapporteras som ett överskott i stället för.

**Ta bort** på ett mängdschema frågar först när mängdschemat är placerat;
bekräftelsen namnger antalet placerade tabeller, och borttagningen tar bort
mängdschemat och varje placering i ett ångrasteg.

Ritnings-PDF-exporten ritar samma rubrik, rader, delsummor och totaler som
vektortext och linjer. Sidintervall, beskärning, lagerval, dolda objekt och
låsta objekt följer samma regler som arbetsytan.

### Totaler och enheter

En total beräknas från de filtrerade raderna och lagras aldrig. **Antal**
räknar rader i stället för att addera fältvärden. En summa, ett medelvärde,
ett minimum eller ett maximum använder endast numeriska celler; ett tomt
värde hoppas över. Om de bidragande raderna inte delar en enhet markerar
tabellen totalen som blandad i stället för att presentera en jämförbar
summa. En avdragsarea bidrar med ett negativt värde.

### Redigera ett mängdschema i Excel (CSV)

Markera ett sparat mängdschema i arbetsytans **Mängdscheman** och välj
**Exportera CSV…** under **Fler åtgärder** i huvudet. Filen är UTF-8 med en BOM
och avgränsaren som matchar appspråket:
engelska använder komman och punkter, svenska använder semikolon och
decimalkomman. Första kolumnen är **ID** och andra **Typ** (**item** eller
**space**); varje synlig mängdschema-kolumn följer som `Label [key]`,
där nyckeln är det inbyggda fältnamnet eller `custom:<field id>`. Tal
förblir numeriska. Text som börjar med `=`, `+`, `-`, `@`, en tabb eller en
vagnretur prefixas med ett apostrof så Excel behandlar den som text;
GridScalr tar bort exakt det skyddet vid import.

![Importdialog för mängdschema-CSV med en ändrad rad, värden före och efter och en tillämpa-åtgärd](screenshots/schedule-csv.png)

- Endast ett mängdschema vars **Rader** är **En rad per objekt** är en
  rundvandringsexport. Ett **Grupperat** mängdschema exporterar sina grupper
  och delsummor skrivskyddat och kan inte importeras.
- **Importera CSV…** är aktiverat för ett mängdschema med en rad per objekt.
  Välj filen; GridScalr upptäcker avgränsaren och BOM och visar en
  torrkörning innan något skrivs.
- Torrkörningen namnger de ändrade raderna med deras värden före och efter,
  de oförändrade raderna, okända fält, okända ID, dubbla ID, fel radtyper,
  ogiltiga värden, skrivskyddade kolumner och mängdschema-rader som inte
  finns i filen. En rad med något ogiltigt värde avvisas och tillämpas
  aldrig.
- **Använd** uppdaterar endast befintliga mätningar och utrymmen via deras
  stabila ID. Den skapar aldrig en mätning, ett utrymme, ett fält eller ett
  mängdschema. En import med flera rader är ett ångrasteg. Om projektet
  ändras medan förhandsvisningen är öppen vägras tillämpningen och du öppnar
  importen igen.
- Importen uppdaterar en mätningens etikett, rum och tagg, ett utrymmes namn,
  rumsnummer, våning, användning och status, och varje anpassat fältvärde.
  Referens- och härledda kolumner (sida, lager, kategori, utrymme,
  antalstyp, symbolstatus, värde, enhet, area och tidsstämplar) listas som
  skrivskyddade i torrkörningen och importeras inte.
- Ett anpassat val importeras via sitt exakta alternativs-id eller etikett.
  Ett flervalsfält exporteras som etiketter separerade med semikolon och
  importeras på samma sätt. Ett ja/nej-fält accepterar `true`/`false`,
  `yes`/`no`, `ja`/`nej`, `1`/`0`. En semikolonfil accepterar ett
  decimalkomma.
- Gränser: en fil, UTF-8, högst 10 MB och 20 000 datarader. En fil över
  gränsen vägras med ett meddelande innan något tillämpas. En CSV-cell
  utvärderas aldrig som en kalkylformel.
- Det finns ännu ingen XLSX-import eller XLSX-export för mängdscheman. Se
  [Kända begränsningar](limitations.md).

Den placerade tabellen, ritnings-PDF:ens tabellutdata och CSV-rundvandringen
levereras alla i Drift Slice 1 på schema 28. XLSX-utdata och CSV-import för
andra projektdata förblir utanför det här avsnittet.

## Rita och anteckna

Använd penna-, linje-, pil-, rektangel-, ellips-, överstryknings-, moln-,
anrops-, stämpel-, triangel- och textverktygen. Ritningsobjekt läggs till i
det aktiva **ritlagret**. Ritlager renderas under mätlager, så
mätetiketter förblir läsbara.

Håll `Shift` medan du ritar linjer, pilar, rektangler eller ellipser för att
låsa vinklar eller proportioner. Samma vinkellås gäller när du drar en
ändpunkt på en linje eller pil, eller en vertex på ett rör/en kanal, för att
forma om den.

**Rektangel** och **Ellips** delar en knapp i verktygsfältet. Klicka på den
(eller långtryck eller högerklicka på den), eller välj **Former** i
kontextraden, för att välja fylld eller endast kontur, färg, linjetjocklek
och heldragen eller streckad. Endast kontur är standarden för nya former:
den har ingen fyllning och träffas endast längs sin kontur, så du kan klicka
på objekten den omsluter. Fyllda former behåller ett klickbart inre. Markera
en rektangel eller ellips för att slå på eller av fyllning och ändra dess
konturstil i Egenskaper.

Varje egen färgväljare har en pipettknapp. Klicka på den och klicka sedan på en
färg på ritningen för att återanvända den färgen för det markerade objektet,
lagret, linjetypen eller verktyget. `Esc` avbryter valet. Förinställda
färgrutor i dialogerna väljer en vanlig färg direkt.

### Revideringsmoln

Välj **Revideringsmoln** (`D`) och klicka på varje hörn. Stäng formen på
första punkten eller tryck `Enter`.

Klicka på molnknappen i verktygsfältet (eller långtryck eller högerklicka
på den), eller välj **Varianter** i kontextraden, för att välja **Moln**
eller **Moln + text**, och en av fyllnadsförinställningarna: **Ingen
fyllning**, **Blå**, **Orange**, **Grön** eller **Röd**. Form och fyllning
är oberoende, så Röd + Moln + text och Röd + Moln finns båda utan separata
verktyg. Standarden är **Moln** utan textruta och utan fyllning.
Kontextraden har också snabba kontroller för **Textruta** och **Fyllning**.
Molnet kan formas om med sina vertexhandtag. Dubbelklicka på molnet, använd
**Redigera text…** i Egenskaper, eller högerklicka på det för att redigera
dess textruta.

Varje moln får en bifogad textruta med en ledarpil till molnets kant.
Markera molnet och dra det runda etikett-handtaget, eller dra inuti
textrutan, för att flytta rutan oberoende. När hela molnet flyttas behåller
rutan sin relativa position.

Dubbelklicka på textrutan, använd **Redigera text…** i Egenskaper, eller
högerklicka på molnet för att öppna inline-redigeraren. Den redigerar
molnets text på plats med typsnittsstorlek, textfärg, fet, understrykning,
vänster/mitten/höger-justering, **Avbryt** och **Klar**, precis som
textverktyget. Dra det kvadratiska handtaget i redigerarens nedre högra hörn
för att ändra storlek på textrutan; den fasta bredden och höjden visas sedan
i Egenskaper. Tom bredd/höjd betyder automatisk storlek.

Moln använder aktuell ritfärg och linjetjocklek. Använd **Fyllning** i
Egenskaper för att lägga till en genomskinlig bakgrundsfärg, ange sedan
**Fyllningsopacitet** till ungefär 20–30 % så att ritningen och texten
under förblir läsbara. Skrafferingsmönster finns ännu inte. Bågstorleken
följer molnets storlek automatiskt; ange en exakt **Bågstorlek** i
Egenskaper om du vill ha mindre eller större bågar. Textrutan är valfri.
Dess typsnittsstorlek, bredd och höjd kan ändras i kontextraden och
Egenskaper; lämna bredd eller höjd tom för automatisk storlek.

### Anrop

Klicka på anropsknappen (eller långtryck eller högerklicka på den) för att
välja ledarfärgen: Blå, Orange, Grön, Röd, Violett eller Grafit.
Textfärgen ändras separat i inline-redigeraren.

Välj **Anrop** (`N`). Klicka på objektet anropet ska peka på och klicka sedan
där textrutan ska sitta. Inline-redigeraren öppnas omedelbart med storlek,
textfärg, fet, understrykning, justering, Avbryt och Klar. Ledaren slutar i
en fylld pil exakt vid målet.

Dubbelklicka på textrutan, använd **Redigera text…** i Egenskaper, eller
högerklicka på anropet för att redigera det inline senare. Dra själva rutan
eller dess vertexhandtag för att flytta texten oberoende, eller dra det
kvadratiska handtaget i inline-redigerarens nedre högra hörn för att ändra
storlek på rutan. Typsnittsstorlek och valfri textrutebredd/höjd finns i
Egenskaper; tom bredd/höjd betyder automatisk storlek. Omslutna rader följer
den uppmätta textrutebredden, så om du ändrar rutans storlek ändras var
raderna bryts.

### Stämpel

Klicka på stämpelknappen (eller långtryck eller högerklicka på den) för att
välja en förinställning för projektstatus, eller välj **Egen…**.
Förinställningslistan använder statusfärgerna. En placerad stämpel kan
fortfarande få en individuell färgöverskrivning i Egenskaper.

Välj **Stämpel** (`S`) och välj en förinställning i kontextraden, dess
**Varianter**-popup eller verktygsutrullningen. Klicka på planen för att
placera den. **Egen…** låter dig skriva en engångsstatus, och
dubbelklickning eller högerklickning på en placerad stämpel redigerar endast
den stämpeln, inte förinställningslistan.

Stämpelfärger följer vanliga statusar: **GODKÄND** är grön, **EJ GODKÄND**
är röd, **FÖR KÄNNEDOM** är blå, **BESIKTIGAD** är violett och
**REVIDERAD** är orange. Samma färger känns igen för de engelska
motsvarigheterna. Anpassade statusar behåller den aktuella stämpelfärgen.
Stämplar använder en fet etikett med bokstavsavstånd.

Projektets stämpelförinställningar hanteras under **Inställningar →
Projektinställningar → Stämplar**. Appstandard för nya projekt lagras lokalt
på datorn; nya projekt ärver dem, medan varje projekt behåller sin egen
lista.

### Pil

Klicka på pilknappen (eller långtryck eller högerklicka på den), eller välj
**Varianter** i kontextraden, för att välja pilspetsar **Enkel** eller
**Dubbel** och en färgförinställning. Samma kontroller för spets och färg
finns i kontextraden och Egenskaper.

### Revideringstriangel

Välj **Revideringstriangel** (`Y`), ange revideringsnumret eller bokstaven i
kontextraden och klicka för att placera triangeln. Dubbelklicka eller
högerklicka på triangeln för att redigera dess revideringstext. Ett valfritt
datum kan anges som dess etikett i Egenskaper.

### Textanteckningar

Välj **Text** (`T`) och klicka på planen. Inline-redigeraren accepterar
flera rader:

- `Enter` bekräftar texten.
- `Shift+Enter` infogar en radbrytning.
- `Esc` avbryter redigeringen.
- Om du klickar utanför redigeraren bekräftas texten också.

Den svävande remsan bredvid redigeraren anger typsnittsstorlek, färg,
rotation, fet, understrykning och vänster/mitten/höger-justering.
Textanteckningar och anteckningsrutor ritas med samma vikt på arbetsytan
och i exporter; fet text använder det feta exporttypsnittet. Dubbelklicka på
en befintlig textanteckning med markerings- eller textverktyget för att
öppna den igen.

### Textrutor

Välj **Textruta** (`Shift+T`) och dra en rektangel. Texten omsluts till
rutans bredd, så flera rutor kan bilda kolumner utan manuella radbrytningar.

- `Enter` infogar en radbrytning. `Ctrl/Cmd+Enter`, klar-knappen eller ett
  klick utanför bekräftar texten.
- `Esc` avbryter redigeringen.
- Remsan anger typsnittsstorlek, färg, fet, kursiv, understrykning och
  vänster/mitten/höger-justering för hela rutan.
- Markera ett intervall inuti redigeraren och använd samma remkontroller för
  att formatera endast det intervallet. Redigeraren visar formateringen live
  medan du skriver. Fet, kursiv, understrykning, storlek och färg lagras per
  körning, så ett ord kan framhävas utan att ändra resten av rutan.
- Klicka på samma kontroll igen på markeringen för att ta bort formateringen.
- Textrutor är transparenta som standard. Slå på **Vit bakgrund** i
  Egenskaper när texten behöver sitta på en heldragen fyllning; textfärg och
  typsnittsstorlek är också redigerbara där.
- Dra ruthandtagen för att ändra storlek på den; texten flödar om. Om texten
  blir högre än rutan varnar en röd streckad kontur dig och texten klipps
  aldrig tyst.
- Dubbelklicka på en befintlig textruta med markeringsverktyget för att
  öppna den igen.
- Äldre textrutor utan formaterade intervall öppnas exakt som innan och
  uppgraderas när du redigerar dem.

Textrutor är användbara för funktionsbeskrivningar, anteckningar över
ritningar och flerkolumnstext på ett blad.

### Rör, kanaler och linjetyper

Välj **Rör / kanal** (`F`) och klicka på sträckans vertexar. Segmenten
förblir horisontella eller vertikala om du inte håller `Shift` för en fri
vinkel, eller segmentet börjar eller slutar på ett explicit fästmål såsom
en ändpunkt, mittpunkt, korsning eller skenrad. Ortoguiden projicerar nu
sig själv på en närliggande skenrad, så ett vertikalt fall landar vid
aktuellt x på den raden och en horisontell sträcka vid pekarens y; segmentet
förblir rakt i stället för att hoppa till den råa pekarvinkeln. En explicit
port- eller symbolfästning kan fortfarande avsluta ett segment i valfri
vinkel när inget mål ligger på guiden. `Enter` eller ett dubbelklick
avslutar sträckan; `Esc` avbryter den.

Högerklicka på ett rör eller en linje nära en skenrad och välj **Anslut till
kanal** för att placera en anslutningspunkt vid exakt tråd-/radkorsningen
på trådens eget ritlager. Åtgärden markerar en korsning i taget och är ett
ångrasteg, så en kabel som korsar fem rader kan bara ansluta till de rader
som är verkliga anslutningar. Högerklicka inom träfftoleransen för en
polylinjes första eller sista vertex och välj **Fortsätt linje härifrån**
för att rita fler segment in i samma objekt med en delad fog; avslutningen
är ett ångrasteg och `Esc` lämnar originalet oförändrat.

Kontextraden väljer mediaklassen: tilluft, frånluft, avluft, uteluft,
värme fram/retur, fjärrvärme fram/retur, tappvatten, kyla, styrkabel och
buss. Klassen anger färg, bredd och streck vid skapandet. Öppna
**Linjealternativ** i kontextraden för att välja linjetypen från en
rullgardinslista, välja en färgruta, ange linjetjockleken, eller växla mellan
heldragen och streckad. Linjeverktyget har samma meny utan linjetypsväljaren.
Ett rör med engångsfärg, vikt eller streck behöver därför ingen ny
mediaklass. Använd **Redigera linjetyper…** för att välja en rad i tabellen och byta
namn, välja en förinställd färgruta eller egen färg med pipetten, viktändra,
växla mellan heldragen och streckad, eller lägga till och ta bort mediaklasser
i redigeringskortet. Befintliga sträckor behåller sin lagrade stil, så
redigering eller borttagning av en klass stilar aldrig om en gammal ritning.

När synliga objekt sträcker sig förbi bladets ritningsområde visar
kontextraden **Utanför ritområdet**. Klicka på den för att skala och
centrera varje olåst, synligt objekt inuti området. Anpassningen är en
ångningsbar ändring; låsta objekt lämnas där de är.

### I/O-skenor

Välj **Symbol** (`B`), öppna fliken **Special** och välj **I/O-skena**, dra
sedan horisontellt. Skenan skapas med fem rader, `PLC/DI/AI/DU/AU`, och
redigerbara legender. Dubbelklicka på skenan, använd **Redigera skena…** i
Egenskaper, eller högerklicka på den för att öppna skendialogen.

- Ladda förinställningen `PLC/DI/AI/DU/AU` eller `M-Bus/DUC/DI/AI/DU/AU`.
- Byt namn på rader och redigera deras legender.
- Lägg till, ta bort och ändra ordning på rader med pilknapparna.
- Visa eller dölj de vänstra märkena och legendraden.

Skenrader är fästmål för rör och styrkablar. Anslutningspunkter är vanliga
små fyllda ellipser; en kabel kan korsa en rad utan att ansluta, så punkterna
placeras explicit. Högerklicka på ett rör eller en linje nära en rad och
välj **Anslut till kanal** för att markera den exakta korsningen med en
punkt på trådens eget ritlager, eller högerklicka nära endera änden av en
tråd och välj **Fortsätt linje härifrån** för att förlänga samma objekt till
nästa rad. Varje åtgärd är ett ångrasteg, och korsningar du inte markerade
förblir rena.

### Ändra storlek och rotera

Markera en textanteckning, pil, rektangel, ellips eller annat ritningsobjekt
för att visa handtag.

- Dra ett hörn- eller kanthandtag för att ändra storlek. Text- och
  stämpelhörnhandtag skalar typsnittsstorleken; symbolhörnhandtag skalar
  signplattan.
- Dra det runda handtaget ovanför markeringen för att rotera. Håll `Shift`
  för att fästa i 15°-steg.
- Med två eller fler markerade objekt visas en gruppruta med hörnhandtag.
  Dra ett hörn för att skala hela markeringen enhetligt. Text och etiketter
  skalar med den; linjetjocklekar, opacitet och rotation förblir oförändrade.
- Rotation för linje, pil, penna och överstrykning bakas in i deras punkter;
  text, rektanglar och ellipser lagrar en rotationsvinkel.
- Mätgeometri förblir vertexredigerbar från sina punkter. Snabbareor med
  rektangel och ellips exponerar sina två motsatta definierande punkter och
  har inget rotationshandtag.

Varje dragning eller inline-redigering är ett ångrasteg.

## Bilder

Använd **Arkiv → Importera → Importera bild…** för att lägga till en PNG
eller JPEG. `Ctrl/Cmd+V` infogar också en bild när urklipp innehåller en;
annars klistrar samma kortkommando in markeringar.

- Bilder bäddas in i projektet, så `.gridscalr`-filen förblir portabel.
- Varje bild begränsas till 20 MB och 4000 px på sin längsta sida. Större
  bilder skalas proportionellt ned.

- PNG-transparens bevaras. JPEG-filer omkodas vid kvalitet 0,85 när
  storleksändring eller storleksminskning behövs.
- En ny bild placeras på den aktuella sidan och på ett synligt, olåst
  ritlager.
- Välj läget **Bakgrund** för att placera bilden ovanför PDF:en men under
  varje markering, eller läget **Anteckning** för att använda vanlig
  lagerordning.
- Egenskaper exponerar opacitet, rotation, lager, synlighet, låstillstånd,
  duplicera och ta bort. Hörnhandtag ändrar storlek proportionellt;
  sidhandtag ändrar en dimension.
- Bilder följer samma synlighets- och låsregler som andra objekt.

![En inbäddad inspektionsbild markerad på planen med bildegenskaper](screenshots/images.png)

## Symboler

Tryck `B` eller välj verktyget **Symbol** i verktygsfältet; vänsterpanelen
växlar till symbolbiblioteket. Biblioteket har tre flikar – **Skyltar**,
**Driftkort** och **Special** – och söker engelska och svenska namn, id:n
och nyckelord. **Special** innehåller driftkortsverktyg såsom I/O-skenan.
Till exempel **Brandsläckare**, **brandsläckare**, **tilluftsdon**,
**värmebatteri** eller **undercentral**.

**Skyltar** innehåller de 52 anläggningsskyltarna:

- Kategorier: **Brandskydd**, **Utrymning och säkerhet**, **Ventilation och
  VVS**, **El och styr**, **Byggdelar** och **Avfall och miljö**.
- Markera en ruta, välj status för nästa placering i kontextraden och klicka
  sedan på ritningen.
- Plattans färg är fast per kategori: röd för brandutrustning, grön för
  utrymning och säkerhet, blå för VVS, gul med svart piktogram för el,
  violett för byggdelar och oliv för avfall.
- En liten hörnmarkör visar inspektionsstatusen: Godkänd, Ej godkänd,
  Åtgärd krävs, Saknas, eller ingen markör för Ej bedömd.
- Ändra status i Egenskaper eller direkt från kolumnen **Status** i
  markeringslistan. Statusen ingår i markerings-CSV:n.
- Skyltar är klassiska plattor med fyllda vektorpiktogram, placerade vid
  24 pt som standard.

**Driftkort** innehåller 156 streckbaserade utrustningssymboler för
driftkort:

- Kategorier: **Instrument**, **Ventiler**, **Pumpar**, **Värmeväxlare**,
  **Ventilation**, **Värme**, **Fjärrvärme**, **Kyla**, **Tappvatten**,
  **Styr och el** och **Allmänt**.
- Symboler är streckteckning med en fast 0,7 pt-linje vid varje storlek,
  placerade vid 40 pt som standard, i nära svart om du inte ger symbolen en
  egen färg: markera en driftkortssymbol och ange **Färg** i Egenskaper för
  att färga just den symbolen, på skärmen och i ritnings-PDF:en. Den tjocka flödespilen använder
  en 1,2 pt-linje. De exporteras som vektorer i ritnings-PDF:en.
- Varje symbol har ett föreslaget taggprefix såsom `FF`, `VVX` eller `GT`.
  Ange valfri fri text i **Beteckning** i Egenskaper; beteckningen följer
  symbolen och dess förskjutning kan justeras. Ingenting numreras
  automatiskt.
- Portar markerar anslutningspunkter för rör, kanaler och kablar för
  fästning och granskning. Schematiska symboler ritar inte sina egna
  anslutningsstubbar för rör eller kanaler; rita rör- eller kanallinjen
  själv och fäst den på en port på symbolkroppen.
- Ventilation inkluderar **Ljuddämpare**, **Dränljuddämpare** med två fulla
  avdelare och **Frånluftsljuddämpare** med två brutna avdelare som möter
  topp- och bottens väggarna.
- **Kompressor, vakuumpump** är cirkeln med två motsatta kordor.
- Anslutningspunkter, pilar, referenser och tagghållare finns i
  **Allmänt**. **Flödespil** är en liten chevron som du kan placera och
  rotera på ett rör för att visa flödesriktning; **Flödespil, tjock** är
  samma chevron med en tyngre linje. De är symboler, så de följer
  ritlagret och samma synlighets- och exportregler som andra symboler.
- Fjärrvärme inkluderar den inline-monterade **Fjärrvärmemätaren** och den
  fristående **Fjärrvärmemätare, panel** med en infattad display och två
  indikatorpunkter. Panelen har inga rörportar och placeras fritt.
- Ventiler inkluderar **Ventil med motorställdon** (M) och **Ventil med
  hydrauliskt ställdon** (H), med ställdonstypen ritad i rutan ovanför
  ventilkroppen. Den enklare **Motorventilen** förblir tillgänglig.
- **Y-sil** är en flänsad Y-koppling med en sil och en liten avtappningsventil.
  **Fördelarventil** är en flänsad cirkel med ett grenutlopp. **Y-sil, typ Y**
  är en flänsad Y-koppling med en rengöringsplugg. Alla tre sitter i
  **Ventiler**.
- Ventilvarianter med ställdon använder en ruta ovanför ventilen:
  **Magnetventil, S-ruta**, **Pilotstyrd ventil** (P), **Viktstyrd ventil**
  (W) och **Driven ventil** (tom ruta). **Självavtappande ventil** har en
  nedåtriktad avtappningspil i stället för en ställdonsruta.
- Fler ventilkroppar inkluderar **Stängd slussventil** (fylld),
  **Handmanövrerad sätesventil** och **Sätesventil** (mittpunkt),
  **Vridventil** (cirkel), **Nålventil** (nål genom mitten) och
  **Reglerventil med membranställdon** (kupol).
- Ytterligare varianter inkluderar **Kikventil** (L-spak), **Flänsad ventil**,
  **Flänsad ventil 2** (mittpunkt) och **Vinkelventil, handmanövrerad**
  (90°-kropp).
- Vinkelvarianter inkluderar **Vinkelsätesventil** (mittpunkt) och
  **Vinkelventil** (90°-kropp), plus **Avlastningsventil** med en fjäder och
  **Avblåsningsventil** med en sned T-gren.
- **Fjäderbelastad slussventil** har en fjäder ovanför standardkroppen.
  **Självverkande avlastningsventil** är en diagonalt halvfylld cirkel.
- Expansionskärlet är en kupad cylinder med en bottenanslutning. Det finns
  som standard **Expansionskärl**, **Expansionskärl, stort** och
  **Expansionskärl, litet**, placerade vid 40, 56 respektive 26 pt som
  standard. Alla tre kan fortfarande ändra storlek.
- Värme inkluderar också **Tank 2** (slutet sadeltak),
  **Tank 3** (öppen topp med ett bottens steg), **Tank 4** (sluten med en
  topp-hals och ett bottensteg) och **Öppen tank** (öppen med platt botten).
  Var och en har en bottenanslutningsport.
- **Stående kärl** är en hög cylinder med kupade ändar.
  **Kärl med kupade gavlar** har en kupad topp, en kupad botten och två ben.
  Båda har en bottenanslutningsport.

- Symboler är ritningsobjekt. De visas inte i mängdtotaler.
- Markera en symbol och använd dess rotationshandtag; håll `Shift` för att
  fästa i 15°. Rotation finns också i Egenskaper.
- Symbolnamnet visas som markeringens etikett. Du kan fortfarande ge ett
  objekt en anpassad etikett.
- Statusmarkören är ett litet vitringat märke i hörnet; den syns på både den
  mörka arbetsytan och vitt papper.

Inbyggda symboler är ursprungliga vektor-tolkningar inspirerade av vanlig
svensk och europeisk anläggnings- och driftkortspraxis. De är inte
certifierat SS-EN ISO 7010-material, är inte reproduktioner av SS-EN
ISO 14617, IEC 60617 eller någon annan namngiven schematisk standard, och
spårades inte från en extern skylt- eller ikonuppsättning. Inget
standarddokument eller kommersiellt symbolbibliotek medföljer appen. Den
genererade designkatalogen kan öppnas från `artifacts/symbol-catalog.html`
efter att `npm run symbols:catalog` har körts.

![Sökbart symbolbibliotek med en markerad brandsläckare, Markeringar grupperade efter kategori och inspektionsstatus](screenshots/symbols.png)

## Lager

Öppna fliken **Lager** i vänsterpanelen. Panelen visar alltid lagren för den
öppna sidan: ett lager som skapats på den sidan eller som används av minst
ett objekt på den. Ett lager som endast finns på en annan sida visas när den
sidan öppnas.

- Ritlager och mätlager har vardera sitt eget avsnitt med ett huvud, ett
  antal och en åtgärdsremsa längst ned.
- **Ögat** visar eller döljer ett lager på den aktuella sidan.
- **Lås** förhindrar flyttning, redigering och borttagning av dess objekt på
  den aktuella sidan.
- Klicka på färgrutan för att ändra lagrets färg. Tryck och dra själva raden,
  till exempel dess namn eller utrymmet bredvid, för att flytta lagret. Ett
  tryck på rutan, chevronen eller en radknapp behåller den kontrollens egen
  åtgärd i stället för att starta en dragning.
- Dubbelklicka var som helst på en lagerrad, eller tryck `F2` på den
  fokuserade raden, för att byta namn på den inline.
- Dra en lagerrad inom dess grupp för att ändra ordning på den.
`Alt` + `Up` / `Down` flyttar det fokuserade lagret ett steg bland sina
  syskon och `Alt` + `Home` / `End` flyttar det till första eller sista
  syskonet; varje flyttning annonseras och är ett ångrasteg.
- Använd sökfältet för att filtrera efter lagernamn, objektetikett, typ
  eller rum. Ett matchande objekt visas i sitt lager, som expanderas
  automatiskt och listar endast de matchande objekten. Filtrering avgränsar
  listan utan att ändra den sparade ordningen, och en dragning medan det är
  filtrerat behåller de lager som inte visades i sina befintliga platser. En
  sökning håller varje träffs gruppsökväg öppen.
- Använd knapparna för expandera allt och fäll ihop allt bredvid sökfältet
  för att öppna eller stänga varje lager och grupp på en gång.
- Använd chevronen för att expandera ett lager och lista dess objekt på den
  aktuella sidan, nyast först. Samma chevron öppnar och stänger en grupps
  nästlade lager. `ArrowRight` och `ArrowLeft` gör samma sak från
  tangentbordet.
- `Ctrl`/`Cmd`-klick, `Shift`-klick eller vanligt klick markerar hela
  lagerrader, och varje markerad rad färgas. Högerklicka på en av flera
  markerade rader för **Dölj markerade**, **Visa markerade**, **Lås
  markerade**, **Lås upp markerade** och **Ta bort markerade**; åtgärden
  gäller hela markeringen som ett ångrasteg.
- Klicka på **Duplicera** i lagermenyn för att kopiera ett lager. En grupp
  kopieras med hela sitt delträd, inklusive varje nästlat lager och objekt,
  och kopian får nya lager- och objekt-ID:n.
- Om du tar bort en grupp tas hela dess delträd bort. Bekräftelsen namnger
  antalet nästlade lager och objekt först, så en mapp aldrig kan försvinna
  med oförklarat innehåll.
- Klicka på ett objekt för att hoppa till dess sida och markera det.
  `Ctrl`/`Cmd`-klick lägger till det i den aktuella markeringen och
  `Shift`-klick markerar intervallet mellan det senast klickade objektet
  och det aktuella, så att Egenskaper och högerklicksmenyn kan redigera
  flera objekt på en gång.
- Dra en objektrad till en annan lagerrad av samma slag för att flytta
  objektet dit, till exempel mellan två mätlager. Ett giltigt mål markeras och
  visar **Flytta hit**; ett ritlager eller låst lager avvisar släppet och
  anger varför, och ett dolt mål märks **Flytta till dolt lager**. Låsta objekt
  kan inte dras, `Esc` avbryter en dragning, och flytten är ett ångrasteg som
  behåller objektets ID, sida, geometri, kategori, rum och anpassade fält. Det
  flyttade objektet markeras och dess nya lager öppnas.
- `Shift+F10` eller menyatangenten öppnar lagermenyn från den fokuserade
  lagerraden, eller objektmenyn (inklusive **Flytta till lager**) från en
  fokuserad objektrad. `Enter` eller `Space` gör det fokuserade lagret till
  mållager.
- Sidor, Lager och Markeringar delar samma fokus-, urvals-, drag- och
  tangentbordskonventioner. Den delade modellen beskrivs i
  **Kortkommandon** och **Arkitektur**.
- Högerklicka på ett lager för lageråtgärder, eller högerklicka på ett
  objekt för kopiera, klipp ut, duplicera, synlighet, lås, flytta och ta
  bort.
- Använd knappen **+** längst ned i ritlageravsnittet för att lägga till ett
  ritlager på den aktuella sidan, och **+** i mätlageravsnittet för att lägga
  till ett mätlager. Knappen **papperskorgen** bredvid tar bort de markerade
  lagren, inklusive en hel flermarkering.
- Flytta det markerade objektet till ett annat lager från Egenskaper,
  objektmenyn eller genom att dra dess rad i Lagerpanelen till mållagret.

![Sidorelaterade mätlager expanderade med den aktuella sidans areor, längder och antal](screenshots/layers.png)

De två avsnitten följer det aktiva temat. I de ljusa temana, Ljus och Ljusgrå,
använder raderna och åtgärdsremsan palettens egen infogade yta, och Medium
Gray behåller den yta den alltid har haft.

![Lagerpanelen i temat Ljusgrön med det expanderade mätlageravsnittet](screenshots/layers-light-green.png)

En sida utan lager visar **Inga lager på sida N ännu** med knapparna för att
skapa lager. Lager behåller sitt namn, sin färg och sin ordning över sidor;
endast synlighet, lås och objektlistan är sidscoped. Sidscoped synlighet
används av träfftestning, fästning, mängder, markerings-CSV och varje
PDF-export.

### Lagergrupper

En grupp är ett vanligt lager som andra lager nästlas under. Det finns inget
separat mappobjekt och ingen andra lagerlista.

- Dra ett lager till mitten av en annan lagerrad för att nästla det där,
  eller tryck `Alt` + `Right` för att nästla det fokuserade lagret under
  lagret ovanför. En släpplinje visar var en rad kommer att hamna och
  målgruppen markeras medan pekaren är över den. De hållna raderna tonas ned
  och ringas in, och linjen följer pekaren vid landningspositionen.
- Tryck `Alt` + `Left`, eller använd **Flytta ut ur gruppen** i
  lagermenyn, för att flytta ett lager tillbaka ut ur dess grupp.
- Nästling stannar inom en typ: ritlager grupperas med ritlager och mätlager
  med mätlager. Om du släpper ett ritlager på ett mätlager vägras det med
  ett meddelande, och ett lager kan aldrig nästlas inuti sig självt eller
  något av sina egna nästlade lager.
- Nästlade lager indenteras och visar en mappikon med ett antal av allt
  inuti. Fäll ihop gruppen för att dölja dess nästlade rader; objekten i en
  ihopfälld grupp döljs också.
- Gruppering staplar inte om lager. Gruppen ordnar lagerpanelen och den
  exporterade strukturen för valfritt innehåll, men målningsordningen är
  oförändrad, så att nästla ett lager aldrig flyttar det framför eller bakom
  ett annat lager på ritningen.
- **Synlighet och låsning ärvs.** En dold grupp döljer varje nästlat lager,
  och en låst grupp låser dem. Ett ärvt tillstånd skrivs på raden som
  **Dold av ”Grupp”** eller **Låst av ”Grupp”**, med hela orsaken i
  verktygstipset, och ögon- och låsknapparna för den raden inaktiveras tills
  gruppen själv ändras. Ett nästlat lager kan fortfarande dölja eller låsa
  sig självt ovanpå det.
- En grupp kan innehålla egna objekt såväl som nästlade lager. Om du tar
  bort en grupp tas båda bort.
- Grupper behåller sin sidomfattning oberoende av sina nästlade lager. Ett
  lager som skapats på sida 1 kan sitta under en grupp som skapats på sida
  3, och en grupp som döljs endast på sida 2 döljer sina nästlade lager
  endast på den sidan. Eftersom panelen endast visar den öppna sidans lager
  visas en grupp närhelst något av dess nästlade lager har innehåll på den
  sidan.

Mätlager och ritlager förblir separata. Väljaren **Lager** i kontextraden
visar vilket lager som tar emot nya objekt. Om det aktiva lagret är dolt
eller låst på den aktuella sidan visar väljaren en varning. Om du väljer ett
verktyg växlas det automatiskt till ett synligt, olåst lager av matchande
typ; om inget finns skapas ett nytt lager på den aktuella sidan.

Dolda objekt renderas, träfftestas eller exporteras inte. Låsta objekt
förblir synliga och exporterbara men kan inte flyttas, redigeras eller tas
bort. Samma regler gäller en dold eller låst grupp och allt nästlat i den.

## Markera och redigera

Använd markeringsverktyget (`V`) för att:

- Klicka på en markering.
- `Shift`/`Ctrl`/`Cmd`-klicka för att lägga till eller ta bort markeringar.
- Dra på tom arbetsyta för att rammarkera allt inuti rutan.
- Flytta markerade objekt tillsammans.

Egenskaper visar markeringen och erbjuder bulkåtgärder:

- Flytta alla markerade objekt av en typ till ett annat lager.
- Ange en gemensam färg och linjetjocklek.
- Dölj eller visa markeringen.
- Lås eller lås upp markeringen.
- Duplicera eller ta bort markeringen.

När varje markerat objekt är en mätning erbjuder Egenskaper också:

- Ange en kategori eller ett rum. Lämna rumfältet tomt och välj **Använd**
  för att rensa rum.
- Ange **Lägg till** eller **Dra av** när varje markerad mätning är en area.
- Ange en objekttyp när varje markerad mätning är en räkning.

Låsta mätningar hoppas över av bulkredigeringar och rapporteras i en toast.
Varje bulkåtgärd är ett ångrasteg, även över lager.

### Urklipp

Det interna urklippet stöder `Ctrl/Cmd+C`, `X` och `V`, och `Ctrl/Cmd+D`
duplicerar markeringen. Om du klistrar in på en annan sida behålls de
ursprungliga PDF-koordinaterna; om du klistrar in på samma sida förskjuts
kopian med 12 pt. Duplicera använder samma förskjutning. Urklippet finns
endast i minnet och delas inte med operativsystemet.

### Hitta och navigera bland mätningar

Öppna **Visa → Markeringslista…**, klicka på knappen **Markeringar** längst
ned i verktygsfältet, eller tryck `Ctrl/Cmd+L` för en dockad, sökbar tabell
över varje mätning och ritning i projektet. Tabellen förblir öppen medan du
navigerar i ritningen. Om du klickar på en rad markeras objektet och det
zoomas till det, begränsat till fyra gånger Anpassa till sida; en markering
som redan är synlig lämnas på plats. Ctrl/Cmd-klick växlar enskilda rader
och Shift-klick markerar ett intervall; tabellen och arbetsytan delar en
markering.

- Filtrera efter **Alla sidor** eller **Aktuell sida**,
  mätningar/ritningar/symboler/antal, mät- eller symbolkategori, antalstyp,
  eller sökfältet. Sökningen matchar också datumen **Skapad** och **Ändrad**.
- Använd **Kolumner** för att visa eller dölja tabellkolumner, inklusive
  **Antalstyp**, **Status**, **Skapad** och **Ändrad**. Namn är alltid
  synligt.
- När minst en synlig rad tillhör en importerad sida lägger tabellen till en
  kompakt kolumn **Importerad** med det förkortade källprojekt-ID:t; håll
  markören över den för källrevideringen och importtiden. Kolumnen härleds
  från de aktuella raderna och sparas inte i en vy, så ett projekt utan
  importerade sidor visar ingen extra kolumn.
- Använd **Gruppera efter** för att skapa ihopfällbara grupper efter
  kategori, rum, antalstyp, sida, lager, eller
  **Byggnad → Våning → Rum**. **Antalstabell** grupperar räkningar efter typ
  och rum. Byggnad och våning kommer från **Sidor → högerklick → Ange
  plats…**. Symboler grupperas efter sin symbolkategori i kategori-gruppen.
  Knapparna för expandera allt och fäll ihop allt ovanför tabellen öppnar
  eller stänger varje grupp på en gång.
- Markeringstabellen är sorterad och grupperad snarare än användarordnad,
  så den följer de delade fokus-, urvals-, filter- och
  ihopfällningskonventionerna men har inget draghandtag eller någon
  släpplinje.
- Klicka på en sorterbar kolumnrubrik för att sortera, klicka igen för att
  vända, och en tredje gång för att återgå till standardordningen
  sida/lager/namn.
- Klicka på en rad för att gå till dess sida och markera markeringen.
  `ArrowUp` / `ArrowDown` / `Home` / `End` flyttar fokus mellan rader,
  `Shift`+klick markerar ett intervall, och `Shift+F10` eller menyatangenten
  öppnar radmenyn.
- Dubbelklicka på ett namn, tryck `F2`, eller använd
  namngivningsknappen för att redigera etiketten inline.
- Ändra lager från radväljaren, ändra symbolstatus från dess statusväljare,
  och använd ögon- och låskontrollerna för synlighet och lås per objekt. När
  flera rader är markerade gäller dessa cellredigeringar hela markeringen.
- Högerklicka på en rad eller markeringen för kopiera, klipp ut, duplicera,
  dölj/visa, lås/lås upp, flytta till lager, ange kategori, ange rum, ange
  status och ta bort. Om du högerklickar på en omarkerad rad markeras den
  först.
- **Markera alla** markerar varje rad som matchar det aktuella filtret.
  **Exportera CSV** skriver markerings-CSV:n för hela projektet, inte bara
  den synliga vyn, och inkluderar båda tidsstämplarna.
- Stäng panelen med dess stängknapp, verktygsfältsknappen eller
  `Ctrl/Cmd+L`. Panelen kommer ihåg sin höjd mellan sessionerna.

### Markeringsvyer

En vy lagrar de synliga kolumnerna, filter för sida/typ/kategori/antalstyp,
söktext, gruppering och sorteringsordning. Vyer tillhör projektet, så en
kollega som öppnar samma `.gridscalr`-fil får samma uppställning.

- Börja från **Alla markeringar**, konfigurera tabellen och välj sedan
  **Fler visningsalternativ → Spara som ny vy…**.
- Välj vyn från väljaren **Markeringsvy** för att tillämpa den. Favoritvyer
  visas först under **Favoritvyer**; fäst eller lossa den aktiva vyn med
  stjärnknappen. Favoriter är en lokal bekvämlighet för den här datorn och
  skrivs inte till projektfilen, så de följer inte med ett
  `.gridscalr`-paket.
- Efter att du ändrat en sparad vy markerar den amberfärgade punkten
  osparade ändringar. Klicka på bockknappen för att uppdatera vyn.
- **Fler visningsalternativ → Hantera vyer…** byter namn på eller tar bort
  sparade vyer. Om du tar bort den aktiva vyn återgår tabellen till Alla
  markeringar.
- Om du tillämpar en annan vy medan det finns osparade ändringar frågar den
  innan de kastas.

## Överstrykningslägen

Klicka på knappen för Moln, Överstrykning, Anrop, Stämpel, Pil, Linje eller
Rör / kanal (eller långtryck eller högerklicka på den), eller välj
**Varianter** i kontextraden, för ytterligare varianter. Den lilla
hörntriangeln visar att alternativ finns. Verktyget **Överstrykning** (`G`)
exponerar också samma tre lägen i kontextraden:

- **Penna** – den ursprungliga frihandöverstrykningen.
- **Rektangel** – dra en genomskinlig överstrykningsruta.
- **Polygon** – klicka på en genomskinlig överstrykningsarea och stäng den
  med `Enter` eller första punkten.

Menyn för överstrykningsvarianter inkluderar också den delade färgpaletten,
så sträck- och fyllningsfärgen kan väljas innan ritning. Befintliga projekt
behåller sina frihandöverstrykningar; nya överstrykningar använder det
valda läget.

## Beställning

Öppna vyn **Beställning** i **Mängdningsarbetsytan** (**Visa → Beställning…**,
`Ctrl/Cmd+Alt+Q`, eller fliken **Beställning** i arbetsytan) för att sammanfatta
de mätningar som för närvarande ingår enligt filtren. Den tidigare fristående
Beställningsdialogen är avvecklad; det äldre menyvalet och kortkommandot öppnar
denna vy. Beställning är upphandlingsvyn: den tillämpar spill och avrundning på
den synliga mängdningen och lagrar aldrig en andra kopia av talen. Objekten och
deras spill, avrundning och delar definieras i **Mängdningsarbetsyta →
Definitioner → Objekt**.

Vyn har en filterpanel, den levande sammanfattningstabellen med brutto, avdrag,
netto, spill och beställningsmängd, och en detaljinspektör med den valda radens
spårning. Varje rad täcker en kategori, ett rum och en mätningstyp; antalsrader
bär också antalstypen, så dörrar, fönster och uttag förblir separata. Kategori-
och rumshuvuden ger delsummor, och en totalrad sammanfattar varje mätningstyp.

- Filtrera efter aktuell eller alla sidor, en kategori, en rumssubsträng,
  eller någon kombination av mätlager. Filtren gäller bara sessionen och
  återställs med arbetsytan; inget sparas i projektet.
- Dolda objekt och dolda lager utesluts som standard och rapporteras i en
  not. Låsta objekt ingår.
- **Inkludera dolda objekt och lager** räknar dem i live-vyn.
- Areaavdrag dras av endast inom samma kategori och rum. Om ett avdrag
  överstiger sin bruttoarea begränsas nettot till noll och raden visar en
  varning.
- Längd- och areavärden använder projektenheterna, inklusive yd². Antal
  använder alltid pcs och grupperas efter antalstyp.
- Mätningar utan skala utesluts och räknas i en not.
- Mätningar utanför mängdning rapporteras med åtgärden **Visa** som öppnar
  Markeringarnas lista **Utanför mängdning**; de kan läggas tillbaka i
  mängdning från Markeringar i ett ångrasteg (låsta objekt hoppas över).

Mängder härleds från de aktuella objekten varje gång data ändras och lagras
aldrig i projektfilen. Markera en rad för att se dess uppdelning och ingående
källor i **Radens underlag**; **Inte räknat – varför** grupperar uteslutningar
efter orsak.

### Spill och avrundning

Ange projektstandarder under **Mängdningsarbetsyta → Definitioner → Objekt**:

- **Spill** är en procent av nettot, från 0 till 100.
- **Avrundningssteg** styr hur beställningsmängder avrundas uppåt. Ett steg
  på 0 betyder ingen avrundning.
- Ett mätt objekt kan överskrida endera värdet i samma lista. Lämna ett fält
  tomt för att ärva projektstandarden.
- Avrundning går alltid uppåt. Antal avrundas alltid till hela pcs även när
  ett annat steg är konfigurerat.
- Beställningsmängd är aldrig lägre än nettot.

### Exportera mängdrapporter

Använd **Exportera CSV…**, **Exportera Excel…** eller **Exportera PDF…** i
Beställningsvyns huvud, eller **Arkiv → Exportera → Mängder till CSV / Mängder
till Excel… / Mängdrapport (PDF)**.

Rapporter täcker varje sida och varje kategori, utesluter dolda objekt och
dolda lager, och inkluderar låsta objekt. Beställningsvyns filter påverkar inte
den exporterade rapporten. Rapporter genereras på begäran och lagras aldrig i
projektfilen.

- CSV är UTF-8 med BOM och CRLF-radbrytningar. Som standard följer
  avgränsaren och decimalsymbolen appspråket: engelska använder komman och
  punkter, svenska använder semikolon och decimalkomman för Excel. Välj
  **Utbyte (RFC 4180)** i Inställningar för komman och punkter i skript och
  andra verktyg. Längd och area behåller tre decimaler och antal förblir
  heltal. Antalsrader inkluderar en kolumn `count_type`.
- Excel-arbetsboken innehåller bladen **Sammanställning**, **Per kategori**,
  **Per rum**, **Per sida**, **Markeringar** och **Källanteckningar**. Den
  genereras från samma objektsdata som CSV- och PDF-exporterna, tillämpar
  samma synlighetsregler och blir aldrig en andra sanningens källa.
- PDF-rapporten är A4 stående med kategoriavsnitt, delsummor, totaler,
  upprepade tabellrubriker, sidnummer, en not om dolda objekt och en varning
  för begränsade avdrag.

## Spara och exportera

### Spara

- **Arkiv → Spara** (`Ctrl/Cmd+S`) skriver en `.gridscalr`-projektfil. Om
  det inte finns några osparade ändringar skriver Spara inte om filen.
- **Arkiv → Spara som…** (`Ctrl/Cmd+Shift+S`) skriver till en ny sökväg och
  fortsätter arbeta där.
- **Arkiv → Spara en kopia…** skriver en säkerhetskopia utan att ändra det
  öppna projektet eller dess sparade tillstånd. Kopian lagrar dokumentlänkar
  relativt till sin egen mapp, så den förblir användbar på egen hand; väntande
  härledda markerings-PDF:er skrivs till kopians egen drawings-mapp. Använd den
  före en riskabel redigering eller före flytt av ett projekt.
- **Arkiv → Underhåll → Säkerhetskopiera nu…** skriver en säkerhetskopia på
  begäran i den lokala appdatamappen.
- **Arkiv → Underhåll → Säkerhetskopior…** listar varje säkerhetskopia för
  det öppna projektet med dess tid, storlek och den projektsökväg den
  skrevs från. **Återställ som kopia** är standarden och öppnar den valda
  säkerhetskopian som osparat arbete. **Ersätt öppet projekt** erbjuds
  endast när projektet är sparat; det binder säkerhetskopian till den
  aktuella sökvägen efter en separat bekräftelse, och ingenting skrivs
  förrän du sparar. **Ta bort vald** och **Ta bort alla** frågar om
  bekräftelse och rör aldrig projektfilen eller en ritning.
- Relativa ritningslänkar i en säkerhetskopia löses från den projektsökväg
  som registrerats med den säkerhetskopian och, när den mappen inte längre
  finns, från mappen för projektet som är öppet i fönstret. Ritningar som
  inte kan hittas listas innan återställningen startar: **Ange ritningar…**
  frågar efter var och en och inläsningen verifierar fortfarande dess
  kontrollsumma. En inaktuell absolut sökväg rapporteras, läses aldrig in i
  stället för den registrerade relativa länken, och om du avbryter lämnas
  det öppna projektet oförändrat.

En skrivbordssparning är villkorad mot den filversion GridScalr läste in. Om
ett annat program, ett andra fönster eller en molnklient ändrade
projektfilen på disk öppnar GridScalr en konfliktdialog i stället för att
skriva över den:

- **Spara som konfliktkopia** är standarden. Den skriver
  `<projekt> (conflicted copy YYYY-MM-DD HHMM).gridscalr` bredvid originalet,
  lämnar diskfilen orörd och behåller ditt projekt öppet.
- **Jämför med versionen på disk** öppnar en skrivskyddad jämförelse av ditt
  projekt i minnet och det tolkade diskprojektet. Den listar sid- och
  objektsantal plus de ändrade, tillagda och borttagna markeringarna,
  ändrade sidor och mängdfält såsom delar per objekt och volymdjup.
  Ingenting slås ihop eller skrivs. Om diskfilen finns men inte är ett
  läsbart projekt faller dialogen tillbaka på filsammanfattningen och säger
  det.
- **Läs om från disk** kastar minnesversionen och öppnar diskfilen efter
  bekräftelse.
- **Skriv över** skriver din version över diskfilen. Detta är en explicit
  faraåtgärd.
- **Avbryt** fortsätter redigera utan att skriva.

En konfliktkopia är en vanlig fil bredvid projektet. **Arkiv → Underhåll →
Konfliktkopior…** listar varje kopia i det öppna projektets mapp med dess
namn, tid och storlek. Samma dialog kan nås från projektstatuspopopen i
statusraden, där kopieantalet visas när det finns minst en.

- **Öppna som projekt** läser in den valda kopian i det här fönstret som ett
  eget projekt. Originalprojektfilen skrivs aldrig; kopian behåller sin egen
  sökväg, så en senare Spara skriver till kopian.
- **Jämför med öppet projekt** öppnar samma skrivskyddade
  revideringsjämförelse som sparkonfliktdialogen. Den listar ändrade sidor
  och markeringar och slår aldrig ihop eller skriver någonting.
- **Ta bort vald** frågar om bekräftelse och tar bort exakt den ena filen.
  Originalprojektfilen och varje annan kopia förblir oförändrade.

Upptäckten matchar endast det dokumenterade namnet för det öppna projektet,
i det öppna projektets mapp. En fil med ett liknande namn ignoreras, och en
symbolisk länk följs aldrig. GridScalr tar aldrig bort en kopia automatiskt,
och vägrar ta bort det öppna projektets egen fil. Om originalprojektfilen
saknas på disk behandlas den sista kvarvarande kopian som projektets enda
version och kan inte tas bort; spara en kopia från **Arkiv** först. Om du
flyttar eller byter namn på projektet stannar kopior som skapats under det
gamla namnet i den gamla mappen och listas inte.

Det finns ingen automatisk sammanslagning och ingen städningspolicy: kopior
är vanliga filer som du hanterar, och att ta bort en är permanent.

GridScalr behåller också rullande säkerhetskopior per projekt i
appdatamappen. Antalet som behålls är en inställning från 2 till 10 i
**Inställningar → Data** (standard 3), och en ny gräns gäller vid nästa
lyckade sparning. Säkerhetskopior roteras vid varje lyckad sparning och
läggs aldrig till i senaste filer eller paketfiler. Om du återställer en
säkerhetskopia öppnas den som en osparad kopia, så välj **Arkiv → Spara
som…** för att behålla den; **Ersätt öppet projekt** i
säkerhetskopieringshanteraren är det explicita alternativet.

Efter varje skrivbordsskrivning läser GridScalr filen tillbaka och
verifierar bytena innan projektet markeras som sparat. Om filen togs bort på
disk behandlar Spara den som en konflikt i stället för att återskapa den
tyst. Webbläsarens reservläge laddar fortfarande ned projektet och kan inte
utföra en villkorad skrivning.

Sparande är atomiskt. GridScalr skriver och spolar en temporär fil bredvid
projektet och ersätter sedan projektfilen i ett enda omnamn. Om skrivning
eller ersättning misslyckas lämnas den föregående filen oförändrad och
felmeddelandet säger det. En krasch under en sparning lämnar därför antingen
det gamla projektet eller det nya, aldrig ingetdera. En avbruten sparning kan
lämna en dold `.tmp`-fil bredvid projektet; själva projektfilen är intakt.
GridScalr tar bort sådana inaktuella sparfiler, och inaktuella mappar för
paketuppackning från samma mapp, efter nästa lyckade projektinläsning. En
temporär fil som en levande process fortfarande äger lämnas i fred, och en
`.previous-`-mapp som innehåller en ersatt version tas aldrig bort.

Käll-PDF:en eller TIF:en skrivs aldrig över. Varje sparning och export löser
verkliga sökvägar, inklusive symboliska länkar och kopplingspunkter, innan
destinationen jämförs med källdokumenten. En skyddad fil vägras även när den
nås via en annan stavning eller en länk, inklusive en andra PDF eller TIF i
ett projekt med flera dokument.

Statusraden visar om projektet är **Sparat**, har **Osparade ändringar**,
eller ännu **Inte sparat till en fil**. Den varnar också när en källritning
saknas eller har ändrats på disk, och visar om autosparning är **på**,
**av** eller **pausad**.

Klicka på chippen för sparad/osparad för att öppna projektstatusens popover.
Den visar tiden för den senaste sparningen, tiden för den senaste
automatiska säkerhetskopian, autosparingens tillstånd och intervall, hur
många valideringsvarningar som väntar, och om en återställningspost finns
tillgänglig. Den visar också antalet konfliktkopior bredvid projektet när
det finns minst en. Popopen är en sammanfattning, inte en historiklogg, och
skriver aldrig någonting på egen hand. Den erbjuder **Säkerhetskopiera nu**,
**Granska återställning…**, **Öppna projektdiagnostiken…** och **Hantera
konfliktkopior…**, och medan autosparning är på erbjuder den också
**Pausa autosparning för den här sessionen** eller **Återuppta
autosparning**. En åtgärd som inte kan köras i det aktuella tillståndet,
såsom **Säkerhetskopiera nu** i webbläsarens reservläge eller
**Granska återställning…** utan lagrad post, är inaktiverad med orsaken i
dess verktygstips. Popopen läser det aktuella lagret, autosparningsinställningen,
återställningssammanfattningen och valideringsresultatet när den öppnas; den
pollnar inte disken eller uppdateras på en timer. Den separata
källstatuschippen är oförändrad.

![Projektstatusens popover med den senaste sparningen, den senaste säkerhetskopian, autosparningens tillstånd, väntande valideringsvarningar och återställningsposten](screenshots/status-popover.png)

Autosparning behåller återställningskopior i en lokal IndexedDB-databas (med
en localStorage-reserv endast när IndexedDB är otillgängligt). Varje kopia
är scopad till ett projekt och en appinstans, så två öppna projekt kan inte
skriva över varandras återställning. Återställningslagring har en
bytebudget på **64 MiB per projekt och 256 MiB för alla projekt på den här
datorn**, utöver gränserna för antalet två autosparingar och tio
kontrollpunkter. Det nyaste autosparingen och den nyaste kontrollpunkten för
varje projekt behålls alltid; äldre poster beskärs äldst först när en
skrivning skulle överskrida budgeten. Ett projekt vars kopia ensam är
större än 64 MiB behåller de två nyaste posterna och inga andra. En full
eller otillgänglig lagring visar en beständig chip **Återställningslagringen
är full** eller **Autosparning misslyckas** i statusraden; om du klickar på
den öppnas återställningscentret så att gamla poster kan tas bort. Spara
projektet till en fil först och frigör sedan utrymme; autosparning återupptas
efter nästa ändring.

Autosparning är på som standard. Den skriver högst en återställningskopia
var 15:e sekund efter en ändring. Öppna **Inställningar → Inställningar… →
Data** för att stänga av den, välja ett intervall på 30 eller 60 sekunder,
eller **Pausa för den här sessionen**. Projektstatusens popover i statusraden
erbjuder samma åtgärder **Pausa autosparning för den här sessionen** och
**Återuppta autosparning** utan att öppna Inställningar. En paus varar tills
du stänger och öppnar GridScalr igen. Om du stänger av autosparning eller
pausar den stoppas periodiska kopior omedelbart; den sparar aldrig
projektfilen. Strukturella kontrollpunkter skrivs fortfarande före
sid-, käll- och importåtgärder, och prompten för osparade ändringar skyddar
alltjämt arbetet när du stänger eller ersätter ett projekt. Ett längre
intervall skriver mer sällan, så mer av ditt senaste arbete riskeras om
appen kraschar.

Om du stänger fönstret med titelradens X, **Arkiv → Avsluta**
(`Ctrl/Cmd+Q`), eller Alt+F4 frågar den innan osparade ändringar kastas.
Om du kastar tas den här sessionens återställningskopia bort och
projektlåset släpps.

### Återställningscenter och öppna annanstans

**Återställningscenter** på välkomstskärmen och **Inställningar →
Inställningar… → Data → Öppna återställningscentret…** öppnar samma dialog.
Den listar varje autosparning och strukturell kontrollpunkt som GridScalr
lagrar på den här datorn, grupperade efter projekt och appinstans. Överst i
dialogen visas hur mycket av återställningsbudgeten på 256 MiB som används,
och varje projekt visar sin egen lagrade storlek. Varje post visar sin
etikett, sparningstid, serialiserade storlek, projektnamnet och sökvägen
(**Inte sparad till en fil ännu** när projektet saknar fil) och om dess
basfilshash fortfarande matchar filen på disk. Ingenting återställs
automatiskt.

- En **autosparning** är osparat arbete som skrivits efter en ändring medan
  ett projekt är öppet. Om du sparar projektet tas den sessionens
  autosparningspost bort.
- En **kontrollpunkt** är en etiketterad kopia som skrivits före en
  strukturell åtgärd, såsom **Före borttagning av sida 12** eller
  **Före byte av källan Plan.pdf**. Kontrollpunkter stannar tills de tas
  bort eller roteras ut.
- En post etiketteras **baserad på den aktuella filen**, **baserad på en
  äldre filversion**, **basfilversion okänd**, **projektfilen saknas**
  eller **osparat projekt**. Centret jämför basfilens SHA-256 som lagrats
  med posten mot den aktuella filen på disk.
- Markera en post och välj **Återställ vald** eller **Ta bort vald**.
  **Återställ** öppnar den kopian som osparat arbete och ersätter projektet
  som är öppet i fönstret; om det projektet har osparade ändringar frågar
  GridScalr innan det ersätts. **Ta bort** tar endast bort den valda posten
  efter bekräftelse. Övriga kopior, kontrollpunkter, appinstanser,
  projektfiler och ritningar rörs aldrig.
- En post baserad på en äldre, okänd eller saknad filversion visar en
  varning i centret och frågar om en andra bekräftelse innan den återställs.
- GridScalr behåller den nyaste autosparingen och den nyaste
  kontrollpunkten för varje projekt och beskär de äldsta posterna först, så
  budgetarna på 64 MiB per projekt och 256 MiB totalt håller även för mycket
  stora projekt. Om du tar bort poster från centret frigörs utrymme
  omedelbart och kräver ingen annan städning.
- När inga poster är lagrade förklarar centret skillnaden mellan en
  autosparning och en kontrollpunkt och erbjuder ingen återställningsåtgärd.

![Återställningscenter som listar autosparingar och kontrollpunkter med deras tid, storlek och basversionstillstånd](screenshots/recovery-center.png)

Före en strukturell åtgärd skriver GridScalr en etiketterad kontrollpunkt
till samma lokala lagring: **Före borttagning av sida 12**, **Före
duplicering av sida 4**, **Före tillägg av…**, **Före import av…**,
**Före ändring av sida 2:s papper till A2** och **Före tillägg av
blad…**. Upp till tio kontrollpunkter per projekt behålls, och
bytebudgeten ovan gäller dem tillsammans med autosparingarna.

I skrivbordsappen kontrollerar öppning av ett projekt också en
sidovagnslåsfil med namnet `<projekt>.gridscalr.lock`. Låset registrerar
appinstansen, projekt-ID:t, öppningstiden, en hjärtslag var 30:e sekund,
projekthashen, en grov värdetikett (`Desktop · Windows`,
`Browser · Linux`) och appversionen. Det innehåller aldrig ett användarnamn,
datornamn eller projektinnehåll.

- Om en annan levande instans har projektet öppet erbjuder GridScalr
  **Öppna endast visning** (standarden), **Ta över** och **Avbryt**. Välj
  **Ta över** endast när den andra sessionen är klar; den andra instansen
  blir endast visning vid sitt nästa hjärtslag eller sparförsök.
- Ett lås utan hjärtslag i mer än fem minuter, eller ett korrupt lås, är
  endast information och blockerar aldrig öppning. En banner för gammalt lås
  erbjuder **Rensa gammalt lås**.
- Låset är rådgivande. Molnklienter och sovande bärbara datorer gör det
  opålitligt; den villkorade sparningen som beskrivs ovan är det faktiska
  skyddet. En krasch kan lämna ett gammalt lås i upp till fem minuter.

#### Sessioner med endast visning

En session med endast visning är ett verkligt inspektionsläge. Bannern och
statusraden säger **Endast visning**, och inget kommando ändrar projektet:

- Panorering, zoom, sidnavigering, sök, referenspanelen och att markera ett
  objekt för att läsa dess Egenskaper fortsätter att fungera. Sök läser
  fortfarande PDF-textlagret och eventuell OCR-text som redan lagrats i
  projektet; att köra OCR igen är inaktiverat eftersom det skulle lagra ett
  sidindex i projektet.
- Export, paket och **Arkiv → Spara en kopia…** fortsätter att fungera. En
  vanlig Spara och Spara som vägras.
- **Mängdningsarbetsytan** öppnas läsbar i en session med endast visning: varje
  vy och rad kan navigeras, sökas och filtreras och hjälpen är tillgänglig,
  medan redigeringskontroller är inaktiverade med orsaken för endast visning
  och Beställnings-exporter följer de vanliga skrivskyddade reglerna. Även
  dockans förhandsvisning förblir läsbar.
- Rit- och mätverktyg, inline-redigerare, dragning, storleksändring,
  rotation, vertexredigeringar, bulkredigeringar, objektkommandon,
  lager- och kategoriändringar, sidändringar, egenskapsfält, ta bort och
  klistra in är inaktiverade. Deras menyposter, kontextmenyer och
  kortkommandon är också inaktiverade eller ignorerade.
- **Ta över för att redigera** i bannern kontrollerar projektlåset igen
  innan redigering aktiveras. Om ett annat levande fönster fortfarande äger
  projektet förblir sessionen endast visning och förklarar varför. Ett
  gammalt, korrupt eller saknat lås ersätts och redigering startar
  omedelbart.
- Att ta över är explicit. Ingenting aktiverar redigering tyst, och en
  session med endast visning skriver aldrig över projektfilen.

Medan ett skrivbordsprojekt är öppet kontrollerar GridScalr projektfilens
stämpel var några sekunder när fönstret är synligt. Om filen ändrades
utanför appen erbjuder en icke-blockerande banner **Läs om från disk**.
Omläsning frågar innan osparade ändringar kastas. Webbläsarens reservläge
har inget sidvagnslås, ingen filbevakare och ingen verkställighet av endast
visning; det behåller endast den scopade IndexedDB-återställningslagringen.

### Dela ett projektpaket

**Arkiv → Skicka & dela → Dela projektpaket…** är delningsåtgärden för ett
projekt. Den skriver projektet och dess ritningar som ett enda standard-ZIP
med namnet `<projekt>.gridscalr.zip`. Paketet är en transportbehållare;
`.gridscalr`-formatet är oförändrat, och mottagaren öppnar det med
**Arkiv → Skicka & dela → Öppna paket…** eller genom att packa upp projektet
och dess `documents/`-mapp. Den utplattade ritnings-PDF:en förblir den
deterministiska ritningsexporten, medan paketet är det som bär det
redigerbara projektet till en annan dator.

![Dialogen för att dela projektpaket med valfria exporter och TIF-skanningar](screenshots/package.png)

- Paketet innehåller `README.txt`, `manifest.json`, projektfilen och de
  refererade PDF:erna under `documents/`.
- Absoluta dokumentsökvägar från din dator tas bort. PDF:er länkas via
  `documents/`.
- Varje hanterad ritning ingår en gång, även när flera sid- eller
  dokumentposter delar samma kopia. Paketering ändrar inte det levande
  referens- eller hanterad-kopia-läget.
- En hanterad kopias originalkällsökväg rensas inuti paketet, så att ett
  mappnamn från din dator inte följer med. Dess originalkontrollsumma
  stannar som proveniens.
- Ett färg-TIF-dokument reser som sin härledda cache under `derived/` i
  paketet, och dess originalskanning ingår då aldrig; manifestet listar
  cachen med sin egen typ så du kan se vilken form paketet bär. En inbäddad
  TIF kan fortfarande inkludera sin originalskanning under `source-scans/`,
  vilket är valfritt och av som standard.
- Mängd-CSV-, Excel- och PDF-rapporter och en utplattad ritnings-PDF är
  valfria och av som standard. Välj dem i paketdialogen när mottagaren
  behöver utdatan.
- `manifest.json` registrerar paketformatets version, appversion,
  skapandetid, projektschema, projektkontrollsumma, och storleken och
  SHA-256 för varje medföljande fil. Manifestversionen är oberoende av
  projektschemat.
- Om en refererad ritning saknas stannar paketeringen och listar de saknade
  filerna. Om en ritning inte längre matchar kontrollsumman som lagrats i
  projektet, välj **Avbryt** och länka om, eller **Använd aktuella
  ritningar** för att uppdatera endast kopian inuti paketet. Det öppna
  projektet ändras aldrig.
- Dialogen visar den förväntade okomprimerade storleken medan du väljer de
  valfria exporterna. GridScalr vägrar ett paket som är större än gränsen
  på 2 GiB okomprimerat, och en destination utan plats för paketet plus en
  reserv på 64 MiB, innan något skrivs.
- Utdatafilen omfattas av samma skydd mot källritningar som varje annan
  export.

**Arkiv → Skicka & dela → Öppna paket…** verifierar manifestet och varje
kontrollsumma innan en ny uppackning öppnar projektet. Paketet packas upp
till `<paketmapp>/<projektnamn>/`. Om den mappen finns, öppna den befintliga
uppackningen (inklusive eventuella redigeringar som gjorts där) eller
ersätt den med en ny; du kan också välja en annan mapp. Om du avbryter tas
temporära filer bort och paketet lämnas orört. Den uppackade kopian kan
redigeras; själva paketfilen ändras inte.

Du kan också packa upp paketet själv och öppna `.gridscalr`-filen med
**Arkiv → Öppna projekt…**. Behåll `documents/`-mappen bredvid projektfilen
så att de relativa länkarna löses.

Paket är inte krypterade och inte kryptografiskt signerade; kontrollsummorna
upptäcker korruption och oavsiktliga ändringar. Dela projektpaket och Öppna
paket kräver skrivbordsappen och är inaktiverade i webbläsarens reservläge.

### Skicka med e-post

**Arkiv → Skicka & dela → Skicka med e-post…** öppnar samma
ritningsexportdialog som **Ritning som PDF…**, och öppnar sedan ett nytt,
osänt utkast i din lokala e-postklient med `<projekt>-markups.pdf` bifogad.
Sidintervall, beskärning, synliga lager, etiketter, kalibreringslinjen,
teckenförklaringen, valfria läsar lager och granskningsanteckningar följer
samma regler; dolda objekt och dolda lager bifogas aldrig.

PDF:en skrivs till en appägd `mail-outbox`-mapp inuti appcachen innan
klienten startas, och bilagan är alltid den kopian, aldrig en källritning.
Mappen behåller de tio senaste bilagorna; äldre beskärs. Över 20 MB varnar
GridScalr och erbjuder **Fortsätt**, **Exportera till disk i stället**
eller **Avbryt**.

- Windows använder Simple MAPI via standard-MAPI-klienten, vanligtvis
  Outlook, och faller tillbaka på `outlook.exe /a` när Simple MAPI är
  otillgängligt.
- macOS skapar ett synligt Mail.app-utkast. macOS kan be om tillstånd att
  styra Mail första gången.
- Linux använder `xdg-email --attach` och faller tillbaka på
  `thunderbird -compose attachment=…`.

Om ingen klient öppnas namnger GridScalr den sparade PDF:en och erbjuder
**Visa filen**, så en misslyckad start aldrig är tyst. Webbpost i en
webbläsare stöds inte eftersom en `mailto:`-länk inte kan bifoga en fil.
Skicka med e-post är endast för skrivbordet och inaktiverat i webbläsarens
reservläge.

### Exportera

**Arkiv → Exportera** innehåller:

- **Ritning som PDF…** – öppnar ritningsexportdialogen. Välj hela sidor eller
  ett markerat område, aktuell sida / alla sidor / ett sidintervall,
  synliga lager, etiketter, kalibreringslinjen, en valfri
  teckenförklaring, och valfria läsar lager eller granskningsanteckningar.
  Exporten skriver `<projekt>-markups.pdf`.
  **Markerat område** går in i ett engångsbeskärningsläge. Dra en rektangel,
  justera den med handtagen, tryck sedan `Enter` eller **Använd område**.
  `Esc` avbryter. Beskärningen lagras relativt till sidan och tillämpas på
  varje markerad sida.

  Ett lager som är dolt på varje sida listas men är inaktiverat. Ett lager
  som är dolt på en sida hoppas över där och exporteras fortfarande där det
  är synligt. Dolda objekt utesluts alltid; låsta objekt exporteras.

  **Teckenförklaring** lägger till en separat A4-sida i slutet av exporten.

  **Valfria lager (OCG)** är av som standard. När det är aktiverat blir
  varje exporterat synligt lager en verklig PDF-grupp för valfritt innehåll
  som kompatibla läsare kan växla. Den utplattade ritningen är oförändrad.
  Ett lager som är dolt på en sida omsluts endast där det är synligt, men en
  läsare växlar gruppen för hela filen, så om du stänger av den döljs det
  lagret på varje sida i exporten. En lagergrupp skrivs som en nästlad mapp
  i läsarens lagerlista, med hjälp av standardens ISO-arrayform som
  Firefox pdf.js-motor nästlar. En mapps etikett kan inte växlas, så en
  grupp som också innehåller objekt visar mappen plus en markerbar post med
  samma lagernamn; den posten växlar endast gruppens egna objekt, medan
  dess nästlade lager behåller sina egna poster. En dold grupp eller dold
  förfader tar bort hela sitt delträd från exporten, och en grupp med
  ingenting synligt skrivs aldrig. Dolda lager och dolda objekt exporteras
  aldrig, med eller utan OCG.

  **Granskningsanteckningar** är av som standard. När det är aktiverat får
  synliga objekt också standard-PDF-anteckningar (`Square`, `Circle`,
  `Line`, `PolyLine`, `Polygon` eller en klistrande `Text`-not) med en
  rektangel, färg, innehåll och författaren **GridScalr**. De är en
  granskningsartefakt för andra PDF-läsare, inte ett redigerbart
  GridScalr-projekt: GridScalr bifogar inga utseendeströmmar, kodar inga
  objektsdata för rundvandring, ersätter eller döljer inte den utplattade
  grafiken och kan inte importera anteckningar som redigerats någon annanstans.
  Låsta objekt antecknas och dolda objekt inte.
- **Visa som PNG** – exporterar den renderade sidan och markeringslagren vid
  den aktuella vyn.
- **Markeringar till CSV** – exporterar sida, typ, lager, etikett, beräknat
  värde, enhet, detaljer, PDF-koordinatvertexar, symbolnamn,
  symbolkategori och inspektionsstatus.
- **Mängder till CSV** – skriver `<projekt>-quantities.csv` för kalkylblad
  och upphandlingsverktyg.
- **Mängder till Excel…** – skriver `<projekt>-quantities.xlsx` med blad för
  sammanställning, kategori, rum, sida, markeringar och källanteckningar.
- **Mängdrapport (PDF)** – skriver `<projekt>-quantities.pdf`.
- **Projekt till JSON** – exporterar projektets nyttolast utan att kräva en
  `.gridscalr`-ändelse.

Alla exportformat utesluter dolda objekt och dolda lager. Låsta objekt
exporteras fortfarande. Markeringshandtag, hovringstillstånd och
vertexmarkörer är redigeringshjälpmedel och ingår aldrig i en export.

### Skriv ut ett blad

**Arkiv → Exportera → Skriv ut…** öppnar samma ritningsexportdialog som
**Ritning som PDF…**: sidintervall, markerat område, synliga lager,
etiketter, kalibreringslinjen, teckenförklaringen, valfria läsar lager och
granskningsanteckningar. GridScalr bygger den PDF:en, skriver den till en
appägd `print-outbox/`-mapp i appcachen och öppnar den i den PDF-läsare som
är associerad med `.pdf`-filer. Läsaren äger operativsystemets
utskriftsdialog, där du väljer skrivare, papper och antal kopior. GridScalr
väljer aldrig en skrivare och skriver aldrig ut tyst.

Ange läsarens sidskalning till **100 %** eller **Verklig storlek**, inte
**Anpassa till sida**. Appen kan inte styra den inställningen: om läsaren
skalar bladet är den utskrivna ritningens fysiska skala läsarens, inte
GridScalrs. För ett A3-blad i 1:100, skriv ut vid 100 % på A3-papper och
mät ett känt mått mot en linjal; skrivarens angivna tolerans gäller
fortfarande. Samma sak gäller vid varje pappersstorlek — ett A4-blad som
skrivs ut vid 100 % på A4 ska mäta sant; exporten bär ingen egen
pappersstorleksinställning, så pappret i skrivaren måste matcha bladet. På
Windows rapporterar appen när ingen PDF-läsare är associerad med
`.pdf`-filer, och macOS och Linux använder sin egen associerade läsare.
Utskrift är endast för skrivbordet och inaktiverad i webbläsarens reservläge.

Den temporära PDF:en behålls tillräckligt länge för att läsaren ska hinna
läsa in den. Den tas bort när läsaren inte kan öppnas och när appen startar
nästa gång; utkorgen behåller endast de nyaste få kopiorna.

## Inställningar

Inställningar är uppdelade i två delar. **Inställningar** lagras på
den här datorn och ändrar aldrig projektfilen; **Projektinställningar**
lagras i `.gridscalr`-filen och följer med den.

### Inställningar

Öppna **Inställningar → Inställningar…**. Dialogen grupperar val på
appnivå efter kategori:

- **Allmänt** – gränssnittsspråket: **System**, **English** eller
  **Svenska**, och temat: **System**, **Standard (mellangrå)**, **Ljus**,
  **Ljusgrå**, **Mörkgrå**, **Mörk jade**, **Marinblå**, **Skiffer** eller
  **Grafit**. Båda valen lagras på den här datorn och gäller omedelbart,
  utan att appen startas om. **System** följer operativsystemets
  ljus/mörkerinställning. Temat ändrar endast gränssnittet och
  arbetsytans omgivning; ritningens innehåll och PDF-exporter behåller sina
  färger. **CSV-format** väljer **Lokalt (Excel)** för språket avgränsare och
  decimalsymbol, eller **Utbyte (RFC 4180)** för komman och punkter i
  skript och andra verktyg.
- **Arbetsyta** – expandera båda panelerna eller återställ panelbredderna,
  det ihopfällda tillståndet och verktygsfältsutformningen. GridScalr har en
  fast arbetsyta med tre kolumner; den stöder inte svävande eller dockade
  paneler.
- **Lager** – standardfärger för nya mät- och ritlager. Mätstandard är
  signalröd (`#f70808`) och ritstandard är orange (`#f2a93b`). Varje fält visar
  färgrutan, det läsbara hexvärdet, färgväljaren och pipetten; ändringar sparas
  direkt. Befintliga lager behåller sin färg.
- **Stämplar** – stämpelförinställningarna som nya projekt börjar med.
  **Använd projektets stämplar som standard** kopierar det öppna
  projektets lista till appstandarderna.
- **Data** – autosparning, rullande säkerhetskopior, återställningskopior
  och listan över senaste filer. **Autosparning och återställning** slår på
  eller av kopior, anger intervallet **Skriv högst en gång per** till 15, 30
  eller 60 sekunder, och erbjuder **Pausa för den här sessionen**. Det
  aktuella tillståndet förklaras under kontrollerna. **Rullande
  säkerhetskopior** anger **Säkerhetskopior per projekt** från 2 till 10
  (standard 3); den nya gränsen gäller vid nästa lyckade sparning, och
  **Öppna säkerhetskopiering…** öppnar hanteraren för det öppna projektet.
  **Öppna återställningscentret…** listar varje lagrad autosparning och
  strukturell kontrollpunkt, där en markerad post kan återställas eller tas
  bort och lagringstotaleheten och storleken per projekt visas. **Rensa
  återställningsdata** tar bort varje lagrad återställningskopia och
  strukturell kontrollpunkt, och **Rensa senaste filer** tar bort listan över
  senaste filer. Dessa tar endast bort lokal bekvämlighetsdata; projektfiler
  och källritningar rörs aldrig. Saknade senaste filer markeras och kan tas
  bort en i taget.
- **Diagnostik** – **Aktivera prestandapanelen** slår på den valfria
  inspelaren och dess flyttbara panel. Den är av tills du aktiverar den, och
  om du stänger panelen stängs inspelningen av igen. Panelen beskrivs under
  [Appen känns långsam](#appen-känns-långsam).

![Inställningsdialogen på kategorin Data med autosparningskontroller, innehållsbevaring för rullande säkerhetskopior och återställningscenteråtgärden](screenshots/preferences-data.png)

### Projektinställningar

Öppna **Inställningar → Projektinställningar…** (`Ctrl/Cmd+,`) eller tryck
på knappen **Projektinställningar** i Egenskapers huvud.

Dialogen använder samma kategorimeny som Inställningar:

- **Projekt** – projektnamnet som visas i titelraden, rapporter, exporter
  och föreslagna filnamn, plus den approximativa projektets datastorlek,
  bidragen från inbäddade bilder och OCR, objekt- och sidantal, och
  livestatusen för varje källritning. Om du byter namn på projektet ändras
  inte `.gridscalr`-filnamnet; använd **Arkiv → Spara som…** för det. En
  ritning som saknas eller vars kontrollsumma ändrades på disk markeras här
  och i statusraden innan en export misslyckas, tillsammans med om den är en
  referens eller en hanterad kopia.
- **Rapport** – valfri anläggning, klient, projektnummer, revidering,
  författare, datum, rapporttitel och anteckningar som visas på
  mängd-PDF:en och i Excel-sammanställningen. Varje metadatafält har en kort
  hjälptext som förklarar var värdet visas; **Anteckningar** är begränsad till
  2000 tecken. **Välj logotyp…** bäddar in en PNG eller JPEG inuti
  projektfilen; **Ta bort logotyp** tar bort den inbäddade kopian.
- **Mätningar** – den aktuella sidans kalibrering eller manuella skala och
  låstillstånd, längd- och areaenheter, **Smarta längdetiketter**,
  projektets etikettstorlek och kompakta areaetiketter. Ändra sidans skala
  från chippen för sidans skala i statusraden. **Smarta längdetiketter**
  visar metriska längder under 1 m i den valda enheten och längre värden i
  meter; mängdrapporter behåller den valda projektenheten. Kompakta
  areaetiketter visar `P 14,48 m` i stället för `Omkrets 14,48 m`;
  enskilda mätningar kan överskrida etikettstorleken i Egenskaper.
- **Visning** – visa rutnätsöverlägg, visa skalreferens, fäst till geometri,
  fästavstånd och en länkrad **Mängdning – inställningar** som öppnar
  **Mängdningsarbetsytan** på **Definitioner → Objekt**. Fästningen träffar
  hörn, ändpunkter, mittpunkter och skärningar inom det valda avståndet i
  skärmpixlar. Popopen **Arbetsyta** i kontextraden ger snabb åtkomst till
  samma enheter och guider.
- **Stämplar** – projektets egna stämpelförinställningar, plus **Läs in
  appens standardvärden i projektet** för att kopiera inställningslistan.

Mängdningsdata finns i **Mängdningsarbetsytan**: **Definitioner** innehåller
**Objekt** (standardkategori, spillprocent, avrundningssteg, mätta och räknade
objekt), **Fält** (anpassade fält och fältuppsättningar) och **Nyckeltal**
(synlighet och källor); **Mängdscheman** innehåller sparade mängdscheman, mallar
och placering.

Projektinställningar lagras i `.gridscalr`-filen och kan ångras medan
projektet är öppet. Inställningar, panelutformning, lagerfärger och
appens stämpelstandarder lagras lokalt och ingår inte i projektet.

## Hjälp

- Fliken **Snabbstart** i **Hjälp** öppnar ett kort arbetsflöde. Hjälpfönstret
  använder en större läsyta på 1000×700 med begränsad textbredd och anpassas
  till mindre fönster. Svenska användare får den svenska snabbstarten,
  användarguiden, arbetsflödena och kortkommandoreferensen, med samma struktur
  som den engelska hjälpen.
- **Hjälp → Arbetsflöden** öppnar uppgiftsinriktade guider för drifttekniker
  och tekniska fastighetsförvaltare.
- **Hjälp → Användarguide** (`F1`) öppnar den här guiden inuti appen.
- **Hjälp → Kortkommandon** (`?`) öppnar kortkommandoreferensen.
- **Hjälp → Diagnostik → Kopiera diagnostik** kopierar en rapport med
  appversionen, projektschemat, plattformen, WebView-versionen,
  byggläget, viewporten, autosparningstillståndet,
  återställningslagringens användning (totalt och per projekt, utan namn
  eller sökvägar) och anonymiserad projektstatistik (dokument, sidor,
  lager, objekt efter typ, kategorier, antalstyper, storlek på inbäddad
  data). Den inkluderar aldrig projektnamnet, ritningsnamn, etiketter eller
  filsökvägar. De senaste körtidshändelserna inkluderas; se
  [Felsökning](#felsökning).
- **Hjälp → Diagnostik → Rapportera ett problem…** visar samma diagnostik
  bredvid länken till problemspåraren, med knappar för att kopiera båda.
- **Hjälp → Diagnostik → Prestandapanel** öppnar den valfria
  prestandapanelen. Den är av tills den aktiveras i
  **Inställningar → Diagnostik**, och om du stänger panelen stoppas
  inspelningen. Panelen beskrivs under
  [Appen känns långsam](#appen-känns-långsam).
- **Hjälp → Om GridScalr** visar den installerade versionen och
  projektschemat, och krediterar utvecklaren, John Pålsson, med hans
  LinkedIn-profil (`linkedin.com/in/johnpalsson`) som ren markerbar text.

Hjälpinnehållet medföljer applikationen. Det använder inte nätverket. Använd
sökfältet för att filtrera det aktuella ämnet, eller
innehållsförteckningen för att hoppa mellan avsnitt. Skärmbilder kan klickas
för att öppnas i full storlek.

## Projektfiler

En `.gridscalr`-fil är UTF-8-JSON. Den innehåller dokumentreferenser,
kalibreringar och platser per sida, inställningar, kategorier, sparade
markeringsvyer, lager, markeringsobjekt inklusive vektorsymboler och
statuser, och inbäddade bilder. Refererade PDF:er bäddas inte in; en TIF:s
omvandlade PDF är en återuppbyggbar cache bredvid projektet eftersom
skanningen inte kan läsas direkt vid rendering.

Nya blad läggs som standard till efter de befintliga sidorna och kan
infogas vid en vald position. Att ta bort en sida är en separat, explicit
åtgärd: den sidans objekt och sidtillstånd tas bort, senare sidor behåller
sina stabila ID:n, och åtgärden kan inte ångras.

Schema version 34 är det aktuella formatet. Schema 34 lägger till valfria ordnade undergrupper i ett projektverktygsset (`ToolSet.groups`, varje `{ id, name, order }`) och valfri undergruppstillhörighet på ett verktyg (`ToolChestTool.groupId`); migreringen från schema 33 lägger inte till något, kopierade set får nya grupp-id:n med bevarad tillhörighet och `copiedFrom`, dubbletter, saknade och set-överskridande gruppreferenser rapporteras av projektdiagnostiken och bevaras i stället för att tyst mappas om eller tappas, och en äldre version vägrar en schema 34-fil i stället för att tappa nya data. Schema 33 lade till den additiva resurstypen `rawSvg` för projektresurser och Verktygslådan: avgränsade ogenomskinliga råa SVG-källbytes i den befintliga base64-datakanalen, innehållsadresserade med SHA-256 över de avkodade byten och med betrodda inbyggda bredd- och höjdvärden, aldrig blandade med normaliserad `svg`-grafik och aldrig tolkade eller infogade i webbläsargränssnittet eller DOM. Migreringen från schema 32 lägger inte till något, så äldre projekt beter sig som förut och en äldre version vägrar en schema 33-fil i stället för att tappa nya data. En `.svg`-fil som saneringen avvisar kan lagras som rawSvg först efter den explicita bekräftelsen per fil i **Använd rå rasterfallback…**; skrivbordsappens avgränsade inbyggda Rust-renderare inspekterar och rasteriserar byten på en bakgrundstråd i kvantiserade storlekar (upp till 4096 px / 16 megapixlar), så ritduk, PNG och PDF blir raster och PDF bäddar in en rasterbild på upp till 300 DPI. Rå markup skickas aldrig till WebView, ett bildelement eller en webbläsares SVG-motor; webbläsarförhandsvisningen avaktiverar fallbackåtgärden med en synlig förklaring och vägrar rå export, medan stödda vektor-SVG:er behåller sin äkta vektorväg. Rå fallbackverktyg kan sparas, kopieras, bytas ut i `.gridscalr-tools` version 2 och paketeras med projektet, och deras råa nyttolaster hålls utanför ångraögonblicksbilder men återställs via den körtidsbaserade nyttolastmappen. Schema 32 utökade den normaliserade sanerade SVG-grafiken med valfria lokala `clipPath`-definitioner och referenser; migreringen från schema 31 lägger inte till något. Schema 31 lade till de sparade formerna för bild-, SVG-, fältuppsättnings- och urvalsverktyg i Verktygslådan, innehållsadresserade projektresursfält (`kind`, `sha256`) och normaliserad sanerad SVG-grafik; migreringen från schema 30 lägger inte till något. Flödena för bild-, SVG-, fältuppsättnings- och urvalsverktyg använder dessa sparade ögonblicksbilder. Schema 30 lade till det valfria projektets verktygslåda (`toolChest`) för egna verktygsset och den valfria `dynamicText`-posten på textbärande objekt, och migreringen från schema 29 lade inte till något av dem. Det behåller etikettstorlekarna
och låsningarna innanför arean från schema 16, OCR-data per sida från
schema 17, typerna radie/diameter/båge från schema 18, vinkel-, lutnings-
och volymmätningarna med ett valfritt `depth` från schema 19,
projektdefinitioner för antalstyper och antalmängd från schema 20, de
återanvändbara antalförinställningarna och markeringsvyerna för antalstyper
från schema 21, den valfria rapportmetadata och referensen till
rapportlogotyp från schema 22, och driftkortsbladsdokument, linjetyper,
polylinjer och skenor från schema 23. Schema 24 lägger till den explicita
sidlistan med stabila sid-ID:n, sidinfogning/omordning/duplicering/borttagning,
tomma projekt och ersatta källor efter **Byt källa…**. Schema 25 lägger till
det explicita lagringsläget referens/hanterad kopia med
originalsökvägsproveniens, plus valfri `provenance` på importerade sidposter
(källprojektets och revideringens identitet, källsidans ID, importtid och
appversion). Schema 26 lägger till ett valfritt `parentId` på ett lager för
grupperade lager, med ärvd synlighet och låsning. Lagerpanelen visar
hierarkin som ett träd, arbetsytan, träfftestningen, mängderna och varje
export tillämpar det ärvda tillståndet, och exporten för valfritt innehåll
skriver den synliga hierarkin som nästlade mappar. Migreringen från schema
25 lägger till inget fält och genererar inget ID: varje befintligt lager
blir en rot, varje lager-, objekt-, sid- och dokument-ID bevaras, och ett
projekt utan `parentId` läses in och beter sig exakt som innan. Äldre
projekt läses in normalt och migreras när de öppnas; ett schema 24-projekt
blir referensläge utan att någon fil flyttas. Ett lager-`parentId` som
saknas, loopar eller länkar två olika typer rapporteras av projektdiagnostiken,
tappas aldrig tyst eller omplaceras. Saknad eller felaktig valfri
proveniens tappas med en inläsningsrapportspost, gissas aldrig. Schema 27
gör en TIF-dokuments inbäddade PDF valfri: den härledda PDF:en kan i
stället namnges av en cachemarkör `derivedPdf` som registrerar
källskanningens kontrollsumma, omvandlarversionen, den härledda PDF:ens
sidantal och cachefilens sökväg i den syskonordnade mappen
`<projekt>.derived/`. Cachen byggs vid import och vid sparning, återanvänds
vid öppning endast medan den nyckeln fortfarande matchar, och byggs om från
skanningen när den saknas eller är inaktuell. Ett schema 26-projekt behåller
sin inbäddade PDF byte för byte och renderas exakt som innan, och migreringen
lägger till inget fält. En markör som inte längre matchar sin källa, en
felaktig markör och ett TIF-dokument utan någon härledd PDF alls rapporteras
av projektdiagnostiken i stället för att gissas på. Schema 28 är det frysta 1.0-
formatet och startar driftdatafundamentet. Det lagrar definitioner för
anpassade fält och fältuppsättningar, ett register över byggnad/våning/rum/zon,
live-schemadefinitioner, schemaplaceringar på en ritning och de synliga
sammanfattningskorten. En mätning kan länka till ett utrymme och bära typade
anpassade värden, och en kategori eller antalstyp kan bära en valfri
sammanfattningsroll. Migreringen schema 27 → 28 lägger endast till tomma
arrayer och de fyra standard sammanfattningskorten: den gör inte om
befintlig rumstext till utrymmen, tilldelar inga sammanfattningsroller och
ger inga objekt anpassade värden. Fältredigeraren, avsnittet **Fält** i
Egenskaper, utrymmesregistret, mängdschemabyggaren, mängdningsdockan/arbetsytan
och den placerade tabellen levererades med Drift Slice 1 och senare delar; en
placerad tabell ritas från sin definition vid renderingstid och ingenting
kopieras på objektet. CSV-rundvandringen för scheman levererades med samma
avsnitt; XLSX och CSV-import för andra projektdata förblir utanför det. Schema
28 var därför formatet som 1.0.0 levererades på; 1.1.0 följde på samma schema
utan migrering, och den enhetliga Mängdningsarbetsytan ändrar inget schema. Schema 29 lade till sparade mängdmallar och
flaggan för att utesluta objekt från mängdning. Schema 30 lägger till det
valfria projektets verktygslåda och `dynamicText` utan att migreringen skapar
något innehåll. Schema 32 lägger till lokal `clipPath`-data i den
normaliserade SVG-grafiken; migreringen från schema 31 skapar inget innehåll.
Schema 33 lägger till den additiva `rawSvg`-resurstypen för den explicita råa
SVG-fallbacken, som lagrar avgränsade råa källbytes och renderas raster av den
inbyggda Rust-renderaren; migreringen från schema 32 skapar inget innehåll.
Schema 31 lade till resursformerna för bild, SVG, fältuppsättning och urval,
innehållsadresserade resursfält och normaliserad SVG-grafik; migreringen från
schema 30 skapar inget innehåll.

## Tangentbord och mus

Den fullständiga listan finns i **Hjälp → Kortkommandon** och i
[shortcuts.md](shortcuts.md). Vanliga åtgärder:

- `V` markera, `H` panorera, `K` kalibrera, `L` längd, `A` area, `C` räkna.
- `P` penna, `I` linje, `U` pil, `R` rektangel, `O` ellips, `G`
  överstrykning, `T` text.
- `B` öppnar symbolbiblioteket.
- `Enter` avslutar en form; `Esc` avbryter ett utkast, rensar markeringen
  eller återgår till Markera.
- `Ctrl/Cmd+Z` ångra, `Ctrl/Cmd+Shift+Z` gör om.
- `Ctrl/Cmd+0` anpassa till sida, `Ctrl/Cmd+1` verklig storlek.
- `Ctrl/Cmd+L` öppnar eller stänger markeringslistan.
- `Ctrl/Cmd+Alt+T` öppnar eller stänger Verktygslådan; `Esc` avbryter ett
  aktiverat verktyg eller stänger panelen.
- `Ctrl/Cmd+Alt+S` växlar Mängdningsdockan, `Ctrl/Cmd+Alt+W` öppnar
  Mängdningsarbetsytan, `Ctrl/Cmd+Alt+Q` öppnar vyn Beställning och
  `Ctrl/Cmd+Alt+R` öppnar Utrymmen.
- `PageUp` / `PageDown` byter sida.
- `Space` + drag panorera temporärt.

## Felsökning

### Appen känns långsam

Öppna **Inställningar → Diagnostik** och aktivera prestandapanelen, eller
välj **Hjälp → Diagnostik → Prestandapanel**. Den svävar ovanför ritningen,
kan dras i sitt huvud, och rapporterar:

- **Ram nu** – hur lång tid den senaste ramen tog: grön under 20 ms, amber
  från 20 ms, röd från 50 ms.
- **Värst (30 s)** – den långsammaste ramen under de senaste 30 sekunderna
  och hur länge sedan det hände, så en fördröjning kan kopplas till vad du
  gjorde.
- **Blockerad** – hur mycket tid gränssnittet tillbringade oförmöget att svara
  på indata under de senaste två sekunderna, och de långa uppgifterna som
  orsakade det.
- **Heap** – arbetsmängden mot den dokumenterade budgeten på 2 GB. Den här
  raden finns endast på Windows; macOS och Linux exponerar den inte.
- **Projekt** – antal sidor, objekt och inbäddade data, så ett tal alltid
  läses mot det projekt det kom ifrån.

Gnistan visar 30 sekunders ramttiid med en markering under varje
sidrendering, ångra, sparning och autosparning. **Visa detaljer** lägger
till en tabell med namngivna intervall — att serialisera projektet,
skalrendering, arbetsyteromritning, PDF-rasterisering, bygge av
operatorlistor, miniaturer, autosparning och projektöppning — med antal,
p50, p95 och max.

**Håll** fryser det senaste fönstret så en topp kan läsas;
**Kopiera sammanfattning** kopierar samma tekniska block, som också läggs
till i **Kopiera diagnostik**. Det bär endast antal, varaktigheter och
storlekar, aldrig ett projektnamn, en objektetikett eller en ritningssökväg,
så det är säkert att bifoga till ett offentligt problem. Panelen är ett
stödhjälpmedel snarare än en referensmätning: ingenting registreras medan
den är stängd, ingenting laddas upp och ingenting skrivs till projektfilen.

### Skalan ser fel ut

Kontrollera att sidan är kalibrerad eller har rätt manuella `1:N`-
förhållande, och att sidskalan inte är låst. Om du tillämpar en skala på alla
sidor hoppas låsta sidor över.

### En mätning saknas i mängderna

Dolda objekt, dolda lager och mätningar utan skala utesluts som standard.
Kontrollera mängdnotisen och aktivera **Inkludera dolda objekt och lager**
endast när du medvetet vill att de räknas.

### En PDF kan inte exporteras

Krypterade käll-PDF:er kan inte plattas ut utan sitt ägarlösenord. GridScalr
visar en varning i stället för att skriva en dellfil.

### En TIF avvisas

GridScalr läser stripped och tiled TIFF:er utan kompression, PackBits, LZW,
Deflate, CCITT grupp 3 eller grupp 4, och JPEG-in-TIFF, i gråskala, RGB(A),
YCbCr eller CMYK. Palettfärg, JPEG 2000, tiled JPEG, tiled CCITT, JPEG i
gammal stil per strip utan en komplett ström, horisontell differensiering
på 1-, 2- eller 4-bitars samples, YCCK-färg, planara kanaler, signerade
eller flyttals-samples, ett rutnät över 65 536 rutor och ovanligt stora
färgsidor avvisas. Meddelandet namnger orsaken. Spara skanningen som en
stripped eller tiled LZW- eller Deflate-TIFF, som en CCITT G4-TIFF, som en
JPEG-TIFF, eller som en PDF.

En mycket stor färguppsättning kan fortfarande nå projektgränsen på
256 MB även om den härledda PDF:en cachaas bredvid projektet, eftersom
sidor, objekt, bilder och OCR stannar i filen. GridScalr varnar när den
härledda cachen når 160 MB eller när filen plus dess cache närmar sig
256 MB. Om ett projekt med färgskanningar blir långsamt att spara, dela det
i ett projekt per byggnad eller våning. Se **TIF-ritningar** om
storleksbudgeten och återställningsvägen.

### Senaste filer öppnas inte i webbläsaren

Webbläsarens utvecklingsläge använder filväljaren och nedladdningar. Nativa
sökvägar, senaste filer och atomisk sparning kräver skrivbordsappen.

### Fönstret startar inte

Starta om appen och se till att Microsoft Edge WebView2 är uppdaterat. På
Linux, kontrollera Tauri-förutsättningarna i README-filen. Startskärmen kan
visa tekniska detaljer för en felrapport.

### Autosparning misslyckas

När återställningskopian inte kan skrivas visar statusraden en beständig
chip **Autosparning misslyckas** tills en autosparning lyckas igen. Om den
lokala lagringen är full läses chippen **Återställningslagringen är full**
och öppnar återställningscentret när du klickar på den, så gamla poster kan
tas bort. Projektet förblir öppet och sparning till en fil fungerar
fortfarande; frigör lokal lagring eller stäng andra webbläsarflikar, och
fortsätt sedan redigera. Använd **Hjälp → Diagnostik → Kopiera diagnostik**
för att inkludera meddelandet och senaste händelser i en felrapport.
Autosparning lagrar aldrig ritningsinnehåll i loggen; sökvägar och namn
rensas bort.

### Något misslyckades utan meddelande

Körtidsfel registreras i en lokal, rullande logg över de senaste 80
händelserna (inget ritningsinnehåll, inga etiketter eller sökvägar).
**Hjälp → Diagnostik → Kopiera diagnostik** inkluderar de senaste posterna
så en underhållare kan se vad som hände efter start. Loggen lagras endast på
den här datorn och laddas aldrig upp.

### En feldialog nämner en filsökväg

En misslyckad filåtgärd behåller den tekniska detaljen på skärmen eftersom
den hjälper felsökning, och den detaljen kan inkludera ett mapp- eller
ritningsnamn. När meddelandet innehåller en absolut sökväg erbjuder dialogen
**Kopiera rensade detaljer**, som kopierar samma meddelande med sökvägar
ersatta av `<path>` och behåller felkoden. **Hjälp → Diagnostik → Kopiera
diagnostik** inkluderar aldrig sökvägar.

