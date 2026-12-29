# Arbetsflöden

GridScalr används för två nära besläktade uppgifter: att registrera det som
finns på en ritning och att omvandla registreringarna till mängder. Verktygen är
desamma; ordningen och resultatet skiljer sig åt.

| Roll              | Vanligt resultat                                                              |
| ----------------- | ----------------------------------------------------------------------------- |
| Drifttekniker     | En markerad ritnings-PDF för en arbetsorder, inspektion eller avvikelse-rapport |
| Teknisk fastighetsförvaltare | En mängdning med kategorier, rum, spill och avrundning för upphandling |

Båda arbetsflödena använder samma lokala `.gridscalr`-projekt. En ritning laddas
aldrig upp och skrivs aldrig över.

## Drifttekniker

Använd det här arbetsflödet när du behöver dokumentera ett platsbesök, markera
en avvikelse eller ge en entreprenör en ritning med tydliga anteckningar.

### 1. Öppna och kalibrera ritningen

1. Öppna PDF:en eller den skannade TIF-filen med **Arkiv → Öppna ritning…**.
2. Välj de sidor du behöver i sidväljaren.
3. Kalibrera sida 1 mot ett känt mått, eller ange den tryckta skalan `1:N` från
   sidskalans chip i statusraden.
4. Lås skalan om ritningen inte får kalibreras om av misstag.

En kalibrerad sida visar skalan i statusraden; hovra över chipen för att se
referenslängden och de exakta millimetrarna per punkt.

En skannad TIF i färg omvandlas en gång till en härledd PDF i den intilliggande
mappen `<project>.derived/`, så att projektfilen bara bär en liten
cache-markering. Behåll den mappen bredvid projektet när du kopierar eller
flyttar det: en saknad cache byggs om tyst från originalskanningen, och om
skanningen också är borta erbjuder öppningsdialogen **Leta upp skanningen…** med
den förväntade sökvägen. En skanning som inte matchar projektets kontrollsumma
vägras.

Sidkorten visar ett märke när ritningen på disk inte längre matchar projektet,
och filterraden ovanför dem avgränsar listan till sidor med **Ändrad källa**,
**Ersatt**, **OCR saknas eller inaktuell** eller **Skalan låst**. Kontrollera
detta före ett platsbesök så att du inte antecknar på ett föråldrat blad.

### 2. Mät det som uppgiften behöver

Välj **Längd** (`L`), **Area** (`A`) eller **Räkna** (`C`). Kontextraden behåller
en kompakt sammanfattning **Ny mätning**, och den utfällbara mätpanelen håller
det aktiva mållagret samt kategori, rum, typ, delar och arealäge, så att
upprepade mätningar förblir konsekventa. Kontrollera enheter och fästning i
**Projektinställningar**. På en pekskärm använder du ett finger för att rita och
två fingrar för att panorera eller nypzooma; en penna har företräde framför
palmtryck. Långtryck på ett objekt för dess kontextmeny.

![Längdverktyget aktivt med Lagerpanelen och mätningens kontext](screenshots/measure.png)

- Använd Längd för rörstråk, kabelvägar, socklar och annat linjärt arbete.
- Använd en rektangel- eller polygonarea för golv-, vägg- eller takareor.
- Använd Räkna för dörrar, fönster, radiatorer, inredning och
  projektspecifika objekttyper. Spara typ, kategori, rum och delar som en
  förinställning när du upprepar samma mängdning på flera våningar.
- Använd reglaget **Dra av** i kontextraden för schakt, öppningar och andra
  areor som inte ska beställas.

Dra en mätetikett för att placera den fritt från närliggande geometri, eller dra
dess hörnhandtag för att ändra storlek på etiketten i pappersrymden.
Högerklicka på en areaetikett och välj **Lås inom området** för att behålla den
inom ett litet rum; storleken anpassar sig efter rummet. **Återställ
etikettposition** och **Återställ etikettstorlek** i Egenskaper återför den
till automatisk placering respektive projektstorleken. Mätningar registrerar
sidans skala när de skapas. De förblir användbara om sidan kalibreras om senare,
såvida du inte avsiktligt uppdaterar befintliga mätningar.

### 3. Markera avvikelsen

Ritverktygen ligger på ritlager, separata från mätningarna. Ett praktiskt
platslager kan innehålla:

- ett revideringsmoln runt det berörda området;
- ett anrop med åtgärden eller observationen;
- en statusstämpel som **BESIKTIGAD**, **EJ GODKÄND** eller en egen status;
- en textanteckning med pil för åtkomst, fritt utrymme eller en tillfällig
  lösning.

![Revideringsmoln, anrop och besiktigadstämpel på ett ritlager](screenshots/markups.png)

Klicka, högerklicka eller långtryck på verktygen Moln, Anrop, Stämpel och Pil
för att välja varianter, färger och förinställningar. Varje objekt kan ändå
döljas eller låsas individuellt utan att lagret ändras.

På ett driftkortsblad behåller ett rör eller en styrkabel sin räta linjeledare
när den når en rad på en I/O-skena. Högerklicka på en tråd nära en rad och välj
**Anslut till kanal** för att markera den exakta korsningen med en
anslutningspunkt, eller högerklicka nära endera änden av tråden och välj
**Fortsätt linje härifrån** för att förlänga samma stråk till nästa rad. Båda
åtgärderna är ett ångrasteg, och rader som tråden bara korsar förblir omarkerade.

### 4. Exportera arbetsordern

1. Välj **Arkiv → Exportera → Ritning som PDF…**.
2. Välj aktuell sida, alla sidor eller ett sidintervall.
3. Välj hela sidor eller ett valt beskärningsområde.
4. Inkludera de synliga lagren, etiketterna, kalibreringslinjen och, när det är
   användbart, en teckenförklaring. För en mottagare som granskar i en annan
   PDF-läsare kan du eventuellt aktivera **Valfria lager (OCG)** eller
   **Granskningsanteckningar**. Båda är av som standard, behåller den
   utplattade ritningen intakt, och anteckningar är en granskningsartefakt
   snarare än ett redigerbart projekt. Med OCG aktiverat skrivs en lagergrupp
   i standardens nästlade form som Firefox och pdf.js läser, så den nästlar
   under sin mapp i läsarens lagerlista; en grupp som också innehåller objekt
   upprepar sitt namn på en markerbar post för sitt eget innehåll.
5. Spara filen under ett nytt namn.

![Ritningsexport med sidor, lager, etiketter och teckenförklaringsval](screenshots/export.png)

Källritningen ändras aldrig. GridScalr vägrar också att spara en export över
något källdokument i projektet.

### Kontrollista i fält

- Sidans skala är korrekt och låst när det är lämpligt.
- Mätningarna använder avsedd kategori och avsett rum.
- Avvikelser ligger på ett ritlager, inte blandade i mätlagret.
- Dolda lager och objekt är avsiktliga; dolt innehåll utesluts från varje
  export.
- Den exporterade PDF:en har de sidor, etiketter och den teckenförklaring
  entreprenören behöver.

## Teknisk fastighetsförvaltare

Använd det här arbetsflödet när ritningssetet ska bli en mängdning, budget eller
upphandlingslista.

### 1. Bygg ritningssetet

Lägg varje våning eller byggnadsdel till ett och samma projekt. Markera flera
sidor i sidväljaren, eller lägg till en andra PDF eller TIF senare med
**Sidor → Lägg till sidor…**.

Om du behöver en sida bara för anteckningar eller skisser lägger du till ett
blankt A3- eller A2-blad med **Lägg till sidor… → Blankt blad** i stället för att
importera en ritning. För att göra ett område av ett befintligt blad till en
egen A4-, A3- eller A2-sida väljer du **Lägg till sidor… → Skapa från markering**
och markerar området; **Arkiv → Nytt projekt… → Skapa från markering** startar
ett projekt med en sådan sida. Källritningen ändras inte.

Nya sidor läggs till efter befintliga sidor som standard. Befintliga sidnummer
och mätningar flyttar sig inte om du inte ändrar ordning på eller tar bort en
sida.

Om en ritning anländer senare släpper du PDF:en eller TIF-filen på sidkorten.
Den vanliga sidväljaren och **Förhandsgranskning av import** visas, infogningslinjen visar
var sidorna landar, och hela importen är ett ångrasteg. Dra ett kort, eller
tryck `Alt` + piltangenter, för att lägga bladen i ritningsordning;
**Infoga sida före…** / **Infoga sida efter…** i sidmenyn namnger målet först,
och omordning och infogning är vardera ett ångrasteg. **Flytta sidan till
position…** flyttar hela sidmarkeringen till en vald position. Statusfiltret
ovanför korten avgränsar listan till sidor med **Ändrad källa**, **Ersatt**,
**OCR saknas eller inaktuell** eller **Skalan låst**, och varje knapp visar
hur många sidor som matchar. Dragning och släpp är avaktiverat medan ett filter
är aktivt, eftersom släpppositionen skulle vara tvetydig, så välj **Alla**
först.

Kontrollera märkena före en granskning. En sida med **Källan ändrad** betyder att
filen på disk inte längre matchar kontrollsumman i projektet; lös det med
**Läs om källan** eller **Använd aktuell källa**, eller mätta ett omutfärdat set
med **Byt källa…**. En sida med **Ersatt källa** mappades inte till den nya
filen och behöver fortfarande granskas eller tas bort.

### 2. Kalibrera och lås skalorna

Kalibrera en vanlig sida och använd sedan **Tillämpa på alla sidor** när hela
setet delar samma ritningsskala. Tillämpa kopierar skalan men inte låset och
hoppar över sidor som redan är låsta.

Använd **Lås skala** när skalan är verifierad. Detta förhindrar oavsiktlig
omkalibrering under mängdningen.

### 3. Mät per kategori och rum

Kontrollera längd- och areaenheterna i **Projektinställningar → Mätningar →
Enheter**. Ange projektets kategori och rum från den utfällbara mätpanelen för
varje mätning; dess sammanfattning i kontextraden öppnar samma mätpanel.
Rumsnamn kompletteras automatiskt från namn som redan används i projektet.

- Mät bruttoarean per rum.
- Lägg till avdrag för schakt, öppningar och andra ombeställbara areor med
  reglaget **Dra av** i kontextraden.
- Mät vägg-, fasad-, tak- och markmängder i egna kategorier.
- Räkna dörrar, fönster, radiatorer och inredning som stycken, och använd
  **Delar per objekt** när en symbol representerar flera identiska objekt.
- Gruppera Markeringar efter **Antalstabell** och använd filtret för antalstyp
  för att granska en objekttyp i taget. Mängdrapporten behåller en separat rad
  per antalstyp.

![Vald våningsarea med kategori-, rums- och avdragsreglage i Egenskaper](screenshots/hero.png)

Använd **Shift**/`Ctrl`-/`Cmd`-klick eller en markering för att välja flera
mätningar, och tillämpa sedan en kategori, ett rum, ett arealäge, en antalstyp
eller en antalsmängd i en enda ångningsbar åtgärd. Expandera ett lager på fliken
Lager för att kontrollera varje objekt det innehåller; klicka på ett objekt för
att hoppa till det på planen.

Nästla lager i grupper när en våning eller disciplin ska döljas och låsas som en
enhet. Dra ett lager till mitten av en annan rad av samma slag, eller tryck
`Alt` + `Right`; `Alt` + `Left` flyttar det tillbaka ut. En dold grupp döljer
och en låst grupp låser allt inuti den, det ärvda tillståndet skrivs på raden,
och gruppering ändrar aldrig ritningens stapling. Att ta bort en grupp tar bort
hela dess delträd efter en bekräftelse som namnger antalet nästlade lager och
objekt.

### 4. Granska mängder och beställningsinställningar

Öppna arbetsytans vy **Beställning** (**Visa → Beställning…**, `Ctrl/Cmd+Alt+Q`,
eller **Visa → Mängdningsarbetsyta** och fliken **Beställning**). Varje rad
kombinerar en kategori, ett rum och en mätningstyp och visar brutto, avdrag,
netto, spill och beställningsmängd.

![Beställningsvyn i mängdningsarbetsytan med kategorier, rum, avdrag, spill och beställningsmängder](screenshots/quantities.png)

Ange projektets spillprocent och avrundningssteg under **Visa →
Mängdningsarbetsyta → Definitioner → Objekt**. Ett mätt objekt kan åsidosätta
endera värdet i samma lista. Avrundning går alltid uppåt och
beställningsmängden är aldrig lägre än nettot.

Mätningar utan sidskala utesluts och rapporteras i vyn. Dolda objekt och
dolda lager utesluts också som standard; vyfiltren gäller bara sessionen och
noteringen om mätningar utanför mängdning erbjuder **Visa** för att öppna
Markeringarnas lista **Utanför mängdning**.

### 5. Exportera upphandlingsrapporten

Före export öppnar du **Inställningar → Projektinställningar…
→ Rapport → Rapportmetadata** och fyller i fastighet, beställare, projektnummer,
revidering, författare, datum, rapporttitel och anteckningar. **Välj
logotyp…** bäddar in en PNG eller JPEG inuti projektfilen; logotypen visas på
mängd-PDF:en och i Excel-sammanställningen. Dessa fält reser med
`.gridscalr`-filen och överlever projektpacketering.

Använd **Exportera CSV…**, **Exportera Excel…** eller **Exportera PDF…** i
Beställningsvyns huvud, eller **Arkiv → Exportera**.

- CSV är avsedd för kalkylbladsimporter och enkla upphandlingsverktyg. Den är
  UTF-8 med BOM och radslut med CRLF. Som standard följer avgränsaren och
  decimaltecknet appspråket (svenska använder semikolon och decimalkomma;
  engelska använder komma och punkt). Välj **Utbyte (RFC 4180)** i Inställningar
  för komman och punkter i skript och andra verktyg.
- Excel-arbetsboken är den vanliga överlämningen när köparen vill sortera,
  filtrera eller anteckna mängdningen. Den innehåller blad för sammanställning,
  kategori, rum, sida, markeringar och källanteckningar, alla härledda från
  samma objektdata.
- PDF-rapporten är A4 stående med kategoriavsnitt, delsummor, totaler,
  upprepade rubriker och sidnummer.
- Rapportrubriker och talformat följer det valda gränssnittsspråket.

Rapporter täcker alltid varje sida och varje kategori. Beställningsvyns filter
påverkar bara den levande sammanställningen, inte den exporterade rapporten.

### 6. Jämför revideringen före beställning

När konsulten skickar en reviderad ritning behåller du den aktuella mängdningen
öppen och väljer **Arkiv → Jämför → Jämför med revidering…**. Markera den
föregående `.gridscalr`-filen. Referensen öppnas som en skrivskyddad session
bredvid det aktuella projektet. Du kan också trycka `Ctrl/Cmd+Shift+2` för att
öppna **Visa → Referensvy (samma sida)**, välja **Revidering** i panelens
verktygsfält och använda **Öppna…**.

- Använd **Sida vid sida** för att kontrollera geometrin, eller **Överlagring**
  och opacitetsreglaget för att rikta in revideringarna mot varandra.
- Behåll ett detaljblad i referenspanelen med dess sidreglage medan du mäter på
  ett annat blad. **Följ primär** återför referenspanelen till aktuell sida;
  zoom och panorering förblir länkade oavsett.
- Granska **Ändrad**, **Tillagd** och **Borttagen** i panelen. Klicka på en rad
  för att hoppa till objektet; tillagda och borttagna objekt öppnar sin sida i
  referenspanelen.
- Läs varningarna om skillnader i sidantal, ritningsnamn och skala innan du
  litar på jämförelsen.
- Välj **Exportera PDF** för en granskningsfil med sidbilder, varningar och
  skillnadstabellen.

Om bara en ny PDF-ritning anlände väljer du **Arkiv → Jämför → Jämför med
ritning…** i stället. En rå PDF-referens stöder fortfarande sida vid sida,
överlagring, opacitet och jämförelse-PDF:en med sidbilder, men den har ingen
markeringslista eller skillnadstabell.

Referensen slås aldrig ihop och ingen av ritningarna ändras. Stäng jämförelsen
när granskningen är klar, eller spara det aktuella projektet som ny
arbetsrevidering.

### 7. Håll projektet granskningsbart

Använd **Visa → Markeringslista…**, knappen **Markeringar** längst ned på
verktygsskenan, eller `Ctrl/Cmd+L` för att söka, markera och navigera bland
varje objekt på alla sidor. Ett klick på en rad zoomar till det objektet med
25 % andrum samtidigt som hela bladet behålls som yttre gräns. Den dockade
panelen förblir öppen medan du hoppar mellan blad och är det snabbaste sättet
att kontrollera att inget rum eller ingen kategori har missats.

Använd **Kolumner** för att dölja fält som är irrelevanta för den aktuella
inventeringen. Spara upplägget som en **Markeringsvy** så att samma kolumner,
filter och gruppering återkommer nästa gång. Vyer lagras i projektfilen och kan
öppnas av alla som arbetar i den. **Gruppera efter → Byggnad → Våning → Rum**
ger en fastighetshierarki när varje sida har en plats från **Sidor →
högerklicka → Ange plats…**. Typiska vyer är **Ventilation & Aggregat**,
**Brandskydd & Utrymningsvägar**, och en ritningsbaserad granskning för
anteckningar.

Vid brandskyddsrond, ventilationsinventering eller utrustningsinventering
placerar du inbyggda **symboler** från verktyget **Symbol**. Symboler bär en
kategori-färgad klassisk planskylt och en inspektionsstatus. Filtrera
Markeringslistan till **Symboler**, visa kolumnen **Status** och gruppera efter
kategori för att granska allt som saknas, inte är godkänt eller kräver åtgärd.
Statusen ingår i Markeringarnas CSV-export.

![Dockad Markeringslista med en sparad vy, konfigurerbara kolumner, byggnads-/vånings-/rumsgrupper, filter och radåtgärder](screenshots/markups-list.png)

Spara `.gridscalr`-projektet bredvid ritningssetet. Om projektet eller
ritningarna flyttas tillsammans följer GridScalr de lagrade relativa
sökvägarna. Om en käll-PDF har flyttats ber den dig lokalisera den och
verifierar kontrollsumman innan den fortsätter. Statusraden visar
sparad/osparad status och varnar om en källritning försvinner eller dess
kontrollsumma ändras medan projektet är öppet; klicka på chipen Sparad/Osparad
för senaste sparnings- och automatiska säkerhetskopieringstider, autosparningens
intervall, väntande valideringsvarningar, återställningssammanställningen och
antalet konfliktkopior, med **Säkerhetskopiera nu**, **Granska återställning…**,
**Öppna projektdiagnostiken…**, **Hantera konfliktkopior…** och sessionens
pausåtgärd. **Projektinställningar → Projekt → Projektstorlek och källor**
listar samma källstatus och källläget före export.

### 8. Spara säkert mellan datorer

GridScalr kontrollerar projektfilen på disk före varje skrivbordssparning. Om
filen ändrades sedan projektet öppnades visas en konfliktdialog i stället för en
tyst överskrivning.

- Välj **Spara som konfliktkopia** (standarden) för att behålla båda
  versionerna. Kopian skrivs bredvid projektet och diskfilen förblir orörd.
- Använd **Jämför med versionen på disk** för att öppna en skrivskyddad
  skillnadssammanställning för det lokala och diskprojektet, inklusive ändrade,
  tillagda och borttagna markeringar och mängdfält. Den slår aldrig ihop eller
  skriver.
- **Läs om från disk** kastar ändringarna i minnet och öppnar den nyare filen.
- **Skriv över** ersätter den nyare filen med din version. Använd det bara när
  du är säker på vilken kopia som är korrekt.
- En konflikt är inte en sammanslagning. Öppna konfliktkopian och importera
  sidor från det andra projektet om båda versionerna innehåller användbart
  arbete.

När samma projekt redan är öppet i ett annat GridScalr-fönster eller på en
annan dator visar skrivbordsappen sidvagnslåset och erbjuder **Öppna endast
visning** som standard. Använd det för att granska, söka och exportera den
aktuella diskfilen utan att skriva; varje redigeringskommando är avaktiverat.
**Ta över för att redigera** i bannern kontrollerar låset igen och aktiverar
redigering bara när inget levande fönster fortfarande äger projektet. **Ta
över** vid öppning är för fallet där den andra sessionen har avslutats eller
kraschat; det skriver ett nytt lås, och den gamla sessionen blir endast visning
eller får en sparningskonflikt vid nästa skrivning. Ett lås utan hjärtslag på
fem minuter är föråldrat och blockerar aldrig; **Rensa gammalt lås** tar bort
det. Ett chip **Endast visning** i statusraden och bannern betyder att en vanlig
Spara vägras; använd **Arkiv → Spara en kopia…** för att behålla en kopia.

Om projektfilen ändras utanför appen medan den är öppen erbjuder en
icke-blockerande banner **Läs om från disk**. Omläsning frågar innan osparade
ändringar kastas.

GridScalr behåller också avgränsade återställningsögonblicksbilder, en per
projekt och appinstans, plus etiketterade kontrollpunkter före borttagning av
sida, duplicering, sidimport och pappersbyten. Öppna
**Återställningscenter** på välkomstskärmen eller **Inställningar →
Inställningar… → Data → Öppna återställningscentret…** för att se varje post
grupperad per projekt och instans, med dess sparningstid, storlek och
basversionsstatus. En ögonblicksbild märkt **baserad på en äldre filversion**
togs från en annan diskversion; den öppnas först efter en andra bekräftelse.
Använd den vägen efter en krasch i stället för att kopiera en molnfil över en
nyare.

GridScalr behåller mellan 2 och 10 rullande säkerhetskopior per projekt i den
lokala appdatamappen (standard 3, anges i **Inställningar → Data**); gränsen
gäller från nästa lyckade sparning. **Arkiv → Underhåll → Säkerhetskopiera
nu…** skriver en direkt. **Arkiv → Underhåll → Säkerhetskopior…** listar dem
med tid, storlek och ursprungssökväg: **Återställ som kopia** öppnar en
säkerhetskopia som osparat arbete, **Ersätt öppet projekt** binder den till
aktuell sökväg efter en andra bekräftelse och skriver ingenting förrän du
sparar, och **Ta bort vald** / **Ta bort alla** tar bara bort kopiorna i
appdata. Säkerhetskopior är lokala för den här datorn och läggs aldrig till i
senaste filer eller paket. Använd **Arkiv → Spara en kopia…** eller **Dela
projektpaket…** när säkerhetskopian måste resa.

**Arkiv → Underhåll → Konfliktkopior…** listar de kopior som skrivits bredvid
projektet av **Spara som konfliktkopia**. **Öppna som projekt** läser in en utan
att röra originalet, **Jämför med öppet projekt** visar
revideringsskillnaden i skrivskyddat läge, och **Ta bort vald** tar bort en fil
efter bekräftelse. Samma hanterare nås från projektstatuspopopen.

Att spara utan osparade ändringar skriver inte om filen. I webbläsarens
reservläge laddar Spara i stället ned en fil och kan inte kontrollera
diskversionen.

### 9. Skydda delade ritningar och molnritningar

En ritning på en nätverksdelning eller i en molnsynkroniserad mapp kan ersättas
eller flyttas av någon annan. Håll arbetsgeometrin stabil innan du börjar mäta.

1. När GridScalr rekommenderar **Kopiera ritning till projektet** under import
   accepterar du det för en delad eller molnkälla. Spara projektet först om
   GridScalr ber om det; den hanterade kopian ligger i `<project>.drawings/`
   bredvid projektfilen.
2. För ett befintligt projekt högerklickar du på sidan och väljer **Använd
   hanterad kopia**, eller kör **Arkiv → Importera → Konsolidera ritningar…**
   för att kopiera varje kvarvarande refererad PDF i en enda
   kontrollpunktsförsedd åtgärd.
3. Om originalet ändras medan projektet är öppet erbjuder bannern för ändrad
   källa **Läs om**, **Använd aktuell**, **Länka om** och **Kopiera till
   projektet**. Ingenting accepteras automatiskt. **Använd aktuell** accepterar
   kontrollsumman utan att ändra arbetsritningen; **Läs om** läser om filen;
   **Länka om** hittar en flyttad fil och verifierar dess kontrollsumma.
4. Om sidantalet ändrades använder du **Byt källa…** och mappar sidorna. Länka
   inte om och hoppas att sidorna fortfarande stämmer.
5. En hanterad kopia skyddar mot att originalet ändras eller flyttas, inte mot
   att någon redigerar kopian. Kontrollsumman förblir auktoritativ och en ändrad
   kopia rapporteras på samma sätt.
6. Använd **Koppla loss från källan** när kopian nu är mästaren och
   originalsökvägen inte längre spelar roll.
7. Dela projektet när det måste resa: **Arkiv → Skicka & dela → Dela
   projektpaket…** skriver ett enda `.gridscalr.zip` med hanterade ritningar
   inkluderade en gång och avsändarsökvägar rensade. Delning ändrar inte det
   levande källläget.

### Granskningskontrollista

- Varje våning och källdokument ingår.
- Skalorna är kalibrerade och låsta där de ska vara.
- Rum och kategorier matchar upphandlingsstrukturen.
- Avdrag ligger i rätt rum och rätt kategori.
- Spill och avrundning är avsiktliga.
- Rapportmetadata, revidering och logotyp matchar mottagaren.
- Dolt innehåll är avsiktligt.
- Den exporterade CSV-filen, Excel-arbetsboken eller PDF:en matchar de
  granskade mängderna.
- Vid jämförelse av revideringar kontrollerades skillnadslistan och
  jämförelse-PDF:en innan de nya mängderna beställdes.

## Mät rum och ta fram en mängdstabell

Använd det här arbetsflödet när en drifttekniker eller teknisk
fastighetsförvaltare behöver ett rumsregister, en levande area- och
mängduppföljning, och en tabell som kan gå till Excel och tillbaka utan att
lämna det lokala projektet.

All mängdningsinställning finns i **Mängdningsarbetsytan** (**Visa →
Mängdningsarbetsyta**): vyn **Mängdscheman** för levande mängdscheman, vyn
**Beställning** för upphandlingsmängder, vyn **Utrymmen** för rumsregistret och
**Definitioner** för **Objekt**, **Fält** och **Nyckeltal**. Det finns ingen
separat Schema-flik; scheman, mallar och placering finns i **Mängdscheman**.
Arbetsytan öppnas läsbar i en session med endast visning, med redigeringskontroller
inaktiverade och orsaken för endast visning visad. Nästlade byggare och
redigerare är fortsatt flyttbara, icke-modala dialoger ovanpå arbetsytan och
återgår till samma vy och rad.

### 1. Definiera egenskapsfälten

Öppna **Visa → Mängdningsarbetsyta → Definitioner → Fält → Hantera fält…**. Lägg till de
typade värden fastigheten använder, såsom brandklass, komponenttyp eller skick.
Välj **Omfattning** först: **Mätning**-fält fylls i på det valda ritobjektet, och
**Utrymme**-fält fylls i i utrymmesformuläret. Ett fälts **Nyckel** är permanent
eftersom mängdscheman och CSV använder den, medan etiketten kan ändras.
Gruppera fält som vanligtvis fylls i tillsammans till en **fältuppsättning**.
För att återanvända en fältuppsättning i ett annat projekt väljer du **Spara som
fältuppsättningsverktyg…** på dess rad i **Definitioner → Fält**
(eller **Lägg till fältuppsättningsverktyg…** i Verktygslådan), sparar den i
projektet eller på den här datorn och tillämpar rutan i Verktygslådan där.
Förhandsvisningen frågar per konfliktfält eller konfliktfältuppsättning om du
vill behålla den befintliga definitionen eller skapa en ny kopia, och den
skriver aldrig över befintliga fältdefinitioner eller objektvärden.

### 2. Bygg rumsregistret

Öppna arbetsytans vy **Utrymmen** (**Visa → Utrymmen…**). Lägg till byggnaden, sedan en våning, sedan varje
rum eller zon under den. Ett rum bär sitt rumsnummer, namn, våning, användning
och status, och en valfri sidlänk. Använd **Skapa rum från rumstexten** för att
börja från rumsnamnen som redan finns på mätningarna, och flytta sedan rummen
under rätt byggnad och våning.

![Vyn Utrymmen i GridScalrs mängdningsarbetsyta med utrymmesträdet för Main building, Ground floor och två rum i vänsterpanelen, hela utrymmesformuläret i mitten och inspektören för kopplade areamätningar till höger med det valda rummet Office och dess manuella area](screenshots/spaces.png)

Ett **Mätt** rum hämtar sin area från de synliga areamätningar som är kopplade
till det, tillägg minus avdrag, omräknade till m². Dolda objekt och dolda lager
utesluts och låsta mätningar ingår. En **Manuell** area är bara en reserv medan
ingenting är kopplat; en kopplad mätning vinner alltid och raden säger att det
manuella värdet inte används. Om en kopplad mätning saknar sidskala rapporteras
arean som saknad i stället för att visa en delsumma.

### 3. Koppla areamätningarna

Öppna arbetsytans vy **Utrymmen** och välj **+**-länkåtgärden eller
**−**-avlänkåtgärden på en rumsrad. Arbetsytan minimeras och en flyttbar panel
visas ovanför ritningen. Klicka på en eller flera synliga, olåsta areamätningar
på ritningen (eller använd panelens lista) och bekräfta **Lägg till mätningar**
eller **Avlänka mätningar** för att tillämpa hela urvalet i ett ångrasteg och
återvända till rummet i vyn **Utrymmen**; **Avbryt** eller Escape återvänder
till samma rum med projektet oförändrat. Länkval använder temats accentfärg med heldragna konturer och
avlänkval farofärgen med streckade konturer, båda genomskinliga så ritningen
förblir läsbar. Redan kopplade eller inte kopplade mätningar, låsta, dolda och
icke-areamål förklaras, kan inte väljas och listas efter de valbara under **Inte
tillgängliga på sidan**; mätningar utanför mängdning eller utan sidskala går
att välja med varningar, och inaktuella val hoppas över och rapporteras vid
bekräftelse. Tomma sidor och sidor utan valbara mätningar visar en förklaring i
panelkroppen med nästa steg i stället för att upprepa den i sidfoten. Panelens
sidfot förblir synlig medan listorna rullas; när en vald rad tas bort flyttas
fokus till nästa eller föregående borttagningskontroll eller motsvarande
mätknapp utan att listan hoppar. Ritverktygen och Verktygslådan är låsta medan
flödet är öppet; använd `Space` + dra, mittenknappen eller tvåfingersdrag för
att panorera, mushjulet, nyp eller `Ctrl/Cmd +/−` för att zooma och
`Page Up`/`Page Down` för att byta sida. Ledtexten följer pekaren (tryck och
tvåfinger på grov touch, tangentbordsgenvägar på skrivbord, och på touch
hänvisar den till Avbryt eller stängningskrysset); ett tryck väljer vid släpp
och avbryts av rörelse eller ett andra finger, medan tvåfingersdrag och -nyp
lämnar markeringen oförändrad. Inspektörens väljare **Länka mätning…**
finns kvar för enstaka länkar. **Visa på ritningen** i ett rums **•••**-meny markerar och
zoomar till dess första synliga kopplade mätning. Att koppla samma mätning till
ett annat rum flyttar den. Att ta bort ett rum frågar först, kopplar bort dess
mätningar men tar aldrig bort dem, och ett rum med underordnade utrymmen behålls
tills barnen har flyttats eller tagits bort.

### 4. Ange nyckeltalens källor

Öppna **Visa → Mängdningsarbetsyta → Definitioner → Nyckeltal**. Kryssa kategorierna som
matar **Väggar** och antalstyperna som matar **Dörrar** under **Matas av**. **Rum**
och **Area** läser utrymmesregistret. De fyra nyckeltalen läser de källorna,
aldrig namn; ett nyckeltal utan källa visar 0 med en not så att en
saknad källa syns i stället för ett rimligt men felaktigt tal.

### 5. Bygg och placera mängdschemat

Öppna **Visa → Mängdningsarbetsyta → Mängdscheman**. Utan ett sparat schema visar vyn den etiketterade
förhandsgranskningen först: **Skapa mängdschema** lägger till
standardmängdschemat med kolumnerna **Objekt**, **Antal**, **Enhet** och **Värde**
och en rad per objekt, och **Skapa mängdschema och placera…** lägger till det
och öppnar placeringsdialogen i ett ångrasteg. Att öppna vyn skapar aldrig
ett schema av sig självt.

För att bygga ditt eget schema väljer du **+ Nytt schema…** i panelen Mängdscheman, namnger det,
väljer **Källa** (mätningar eller utrymmen) och radläget, och väljer sedan
kolumner från de inbyggda fälten och de anpassade fälten. Lägg till gruppering,
sortering, totaler och filter; förhandsgranskningen använder den verkliga
motorn över de filtrerade raderna. **Spara** skriver definitionen i ett
ångrasteg.

![Mängdschemabyggare med kolumner, gruppering, totaler och förhandsgranskning i realtid](screenshots/schedule-builder.png)

Markera det sparade mängdschemat i **Mängdscheman** och välj **Placera på ritning…** i dess huvud. Välj sida,
bredden i millimeter, radintervallet eller **Alla rader**, och om rubriken och
totalerna ska visas. Det placerade schemat är ett levande ritobjekt: det
flyttas, ändrar storlek på, roterar, låser, döljer och exporteras med sidan,
och det uppdateras när en mätning, ett rum, ett anpassat värde eller en
mängdschemadefinition ändras. När raderna inte får plats varnar Egenskaper och
erbjuder **Fortsätt på ny tabell**.

![Ett levande mängdschema placerat på en våningsplan och markerat, med dess egenskaper i inspektören](screenshots/placed-table.png)

Exportera ritnings-PDF:en för att skriva ut samma rubrik, rader, delsummor och
totaler som vektortext och linjer, eller exportera mängdschemats CSV för Excel.

### 6. Redigera i Excel och importera tillbaka

Välj **Exportera CSV…** under **Fler åtgärder** i Mängdscheman-huvudet på ett mängdschema med en rad per objekt. Filen använder
appspråkets avgränsare och decimaltecken, en UTF-8-BOM och en kolumn `ID` plus
en kolumn `Label [key]` per synligt mängdschemafält. Redigera etiketter, rum,
taggar, utrymmesfälten och anpassade värden i Excel och välj sedan **Importera
CSV…**. GridScalr visar en torrkörning med de ändrade raderna, värden före och
efter, oförändrade rader, okända ID, skrivskyddade kolumner och ogiltiga värden.
En rad med ett ogiltigt värde avvisas som helhet, **Använd** uppdaterar endast
befintliga mätningar och utrymmen via stabilt ID, och hela importen är ett
ångrasteg. Referens- och härledda kolumner såsom sida, lager, kategori,
utrymme, antalstyp och area är skrivskyddade eftersom CSV-filen bär deras
visningsetiketter, inte stabila referenser.

![Importdialog för mängdschema-CSV med en ändrad rad, värden före och efter och tillämpa-åtgärden](screenshots/schedule-csv.png)

### Kontrollista

- Varje rum har en förälder och en användbar area, eller en namngiven varning.
- Källorna till nyckeltalen Väggar och Dörrar är avsiktliga, och nyckeltalens
  totaler matchar planen.
- Mängdschemats kolumner, filter och totaler matchar upphandlingsstrukturen.
- Det placerade schemat får plats i sin ruta och har en fortsättning om det
  inte gör det.
- En CSV-rundvandring ändrade bara de celler som var avsedda att ändras.
- Ritnings-PDF:en och mängdschemats CSV granskades före beställning.

## Återhämta ett projekt delat på två filer

Använd detta när samma ritningsset av misstag redigerades i två
`.gridscalr`-filer och varje fil har ett korrekt blad.

1. Öppna projektet som ska behålla sin sidordning och sina inställningar.
2. Spara en kopia innan du ändrar någonting.
3. Välj **Arkiv → Importera → Importera sidor från projekt…** och markera den
   andra filen.
4. I väljaren markerar du det korrigerade bladet. En sida vars PDF har flyttats
   förblir markerbar och markeras **Filen saknas**; kontrollera dess sidnamn och
   objektsantal och importera den sedan.
5. Granska antalet i **Förhandsgranskning av import** och tabellen **Källfiler**. Länka om
   en saknad PDF med **Länka om…**; ersättningens sidantal och SHA-256-kontrollsumma
   verifieras. Om du vill ha de andra sidorna ändå tar **Hoppa över sidorna**
   bort det dokumentets valda sidor explicit. Om en fil skiljer sig väljer du
   **Använd ändå** för den filen eller länkar om rätt kopia — **Importera
   sidor** förblir avaktiverat tills varje saknad fil har länkats om eller
   hoppats över och varje ändring har bekräftats. Om de importerade
   mätningarna refererar rum, mängdscheman eller anpassade fält som bara finns
   i källprojektet namnger förkontrollen antalet; lämna **Rensa länkar som inte
   kan matchas** av för att behålla länkarna och låta Projektdiagnostiken
   rapportera dem, eller slå på den för att rensa rumslänkarna, ta bort
   placerade tabeller med ett saknat mängdschema och släppa de anpassade
   värdena. Register slås aldrig ihop eller mappas om, och källfilen ändras
   aldrig. Sammanfattningen bredvid knappen visar aktuellt tillstånd för
   saknade och ändrade. Avbryt lämnar båda projekten och källfilerna orörda.
6. Om den gamla, felaktiga versionen fortfarande finns i projektet tar du bort
   den sidan från fliken Sidor. De andra sidorna behåller sina stabila ID och
   mätningar, så det korrigerade bladet tar den gamla positionen och de senare
   visade numren flyttas ned med ett.
7. Ta bort eventuella tomma sidavgränsade lager som lämnats kvar av den borttagna
   sidan från Lagerpanelen.
8. Kontrollera att mängderna, Markeringslistan och ritnings-PDF:en fortfarande
   matchar det avsedda setet innan du sparar.

Importen lägger till sidor som standard, så den flyttar aldrig en befintlig sida
av sig själv. En explicit infogningsposition kan placera de importerade sidorna
på en vald punkt. Källprojektet är skrivskyddat. Importerade sidor behåller
valfri proveniens med källprojektets ID, källrevideringens hash/storlek/mtime,
källsidans ID, importtid och appversion. Importen är ett ångrasteg, men att ta
bort en sida är ett separat strukturellt steg och kan inte ångras. Bekräfta
sidnumren och mängderna innan du tar bort.

## Kontrollera ett skadat projekt

En vanlig sparning validerar projektet först. Dubbla ID, saknade sid- eller
lagerreferenser, hängande kategorier, antalstyper, linjetyper, resurser eller
logotyper, ogiltiga sidintervall och ogiltig bildgeometri är fel: sparningen
stannar och **Projektdiagnostik** öppnas. Varningar såsom inaktuell OCR eller
ogiltig valfri proveniens listas och kan godkännas.

Använd detta när ett projekt inte öppnas rent, en sparning blockeras, eller
någon skickar en fil efter manuell redigering.

1. Läs problemlistan i **Inläsningsrapport** eller **Projektdiagnostik**. Den
   namnger varje problem efter allvarlighetsgrad och entitet och döljer inte
   borttagna data.
2. Välj **Öppna endast visning** när du bara behöver granska eller exportera
   originalet. Redigering är avaktiverad; **Spara en kopia…** behåller en kopia.
3. Välj **Exportera diagnostik…** när filen måste gå till support. Texten
   innehåller endast problemkoder och antal, aldrig ritningsinnehåll, etiketter
   eller sökvägar.
4. Filtrera problemlistan efter allvarlighetsgrad, entitetsslag eller
   reparations-tillgänglighet när rapporten är lång. Filtren avgränsar bara
   listan; **Välj alla visade reparationer** lägger till reparationerna för de
   filtrerade problemen endast. Granska förhandsgranskningen — den listar de
   dubbla omdöpningarna och hängande referenserna en reparation skulle ändra,
   med antal före och efter — kryssa reparationsslagen du behöver och välj
   **Använd valda reparationer**. Ingenting skrivs ännu.
5. Välj **Spara reparerad kopia…** och spara kopian i en ny fil. Originalet
   repareras aldrig på plats och skrivs aldrig över av en vanlig sparning medan
   det är ogiltigt.
6. Öppna den reparerade kopian, granska sidorna, mängderna och källlänkarna, och
   använd den för nästa revidering.

Projektdiagnostikens avsnitt **Källor** kontrollerar varje extern ritning och
rapporterar den som tillgänglig, saknad eller ändrad, och separerar
referensritningar från hanterade kopior. **Länka om…** öppnar om-länkningsflödet
för en ritning igen och **Kopiera till projektet** lagrar en tillgänglig
referens som en hanterad kopia. En saknad eller ändrad ritning är en varning,
aldrig ett skäl att vägra sparningen. Samma avsnitt listar filer i projektets
ritningsmapp som inget dokument refererar, med en storlekssumma; markera dem,
välj **Ta bort oanvända ritningar…**, granska hela listan och bekräfta. En kopia
som fortfarande refereras, eller blev refererad medan dialogen var öppen, tas
aldrig bort. Den explicita åtgärden flyttar filerna till operativsystemets
papperskorg när den finns, annars till en tidsstämplad `.removed`-mapp bredvid
projektet, och Projektdiagnostiken rapporterar den sökvägen. Källåtgärder är
avaktiverade efter en reparation i minnet tills du har sparat den reparerade
kopian.

Projektdiagnostiken kan inte bevisa att en ritning är rätt revidering, att en
mängd är kommersiellt korrekt, eller att varje extern fil fortfarande finns.
Den skyddar projektets interna referenser och förhindrar en tyst förlust av
sidor, objekt eller inställningar; den hittar inte på saknade data.

## Använd SVG-symboler i Verktygslådan

Verktygslådan kan innehålla sanerade SVG-symboler i dina egna set tillsammans med mätningar, stämplar och bilder. GridScalr hämtar inte grafik och paketerar inget externt bibliotek: ladda själv ned en `.svg`-fil, kontrollera licensen och användarrättigheterna och använd sedan **Lägg till SVG-verktyg…** eller släpp filen på ett set. Importdialogen förhandsvisar den sanerade grafiken och förklarar varför en fil som inte stöds avvisades; ritduken, PNG-kompositionen och PDF-exporten ritar den placerade symbolen som äkta vektorgeometri. Se [Var hittar jag SVG-verktyg?](user-guide.sv.md#var-hittar-jag-svg-verktyg) för lämpliga källor, licenskontrollen och ansvars- och ISO-oberoende-noten.

Stödda SVG-filer behåller den normaliserade vektorvägen oförändrad. När den strikta saneringen avvisar en fil visar resultatdialogen den specifika orsaken och, i skrivbordsappen, en åtgärd per fil: **Använd rå rasterfallback…**. När du väljer den öppnas en bekräftelse som namnger exakt filen som konverteras och förklarar att de ursprungliga källbyten lagras innehållsadresserat, bara renderas av den inbyggda skrivbordsrenderaren och medföljande typsnitt, och att resultatet är raster i kvantiserade storlekar där PDF-exporten bäddar in en rasterbild på upp till 300 DPI. Skript, `foreignObject`, externa referenser och ej stödda eller för stora konstruktioner avvisas; saknade eller ogiltiga färger faller tillbaka på objektets eller lagrets färg medan angivna färger inklusive svart behålls. Bekräfta först efter att ha läst varningen — **Avbryt** lagrar ingenting, och en inbyggd avvisning visar sin lokaliserade orsak utan att skapa något objekt, verktyg eller ångrasteg. I webbläsarförhandsvisningen är åtgärden avaktiverad med en synlig förklaring att den bara finns i skrivbordsappen, och stödda vektor-SVG:er importeras fortfarande normalt. Bekräftade rå fallbackverktyg har ett **Rå**-märke och kan sparas, kopieras, bytas ut och placeras som andra SVG-verktyg med befintliga regler för dolda, låsta och skrivskyddade lägen.

## Återanvänd en grupp objekt som urvalsverktyg

Använd det här när en återkommande anteckning består av flera objekt tillsammans — till exempel en notis med ram, en symbol med etikett eller ett inspektionsfoto med en skylt.

1. Markera två eller flera objekt på samma sida och samma lagertyp (alla mätningar eller alla ritobjekt).
2. Högerklicka på urvalet och välj **Spara som urvalsverktyg…**, eller använd samma åtgärd i Egenskaper för flermarkeringen.
3. Kontrollera objekttyper, antal och lagertyp i dialogen, namnge verktyget, välj ett eget set eller skapa ett nytt och välj **Projektet**, **Den här datorn** eller **Båda**.
4. I Verktygslådan aktiverar du rutan med ett klick. En spökbild av hela kompositionen följer pekaren; fästning fungerar som vanligt och **Repeat** håller verktyget aktiverat för nästa placering.
5. Klicka eller släpp på ritningen. Varje objekt placeras med nytt id i det aktiva eller skapade lagret för sorten som ett ångra-steg. De placerade objekten markeras tillsammans som en vanlig flermarkering: flytta eller skala med grupprutan, eller markera ett objekt eller tom yta för att lösa upp gruppen.
6. Redigera de placerade objekten som vanliga oberoende objekt. Senare ändringar av källurvalet eller verktyget ändrar aldrig varandra; använd **Spara som urvalsverktyg…** igen för att skapa en ny värdeögonblicksbild.

Blandade mätnings- och ritobjekt, objekt från mer än en sida, placerade mängdtabeller, dolda objekt och saknade bild-/SVG-resurser avvisas med en förklaring. Spara varje lagertyp för sig. Låsta källobjekt läses som olåsta kopior; skrivskyddade sessioner kan spara på **Den här datorn** men aldrig i projektet.

## Relaterad referens

- [Arbetsytslistor](user-guide.sv.md#arbetsytslistor)
- [Mäta](user-guide.sv.md#mäta)
- [Rita och anteckna](user-guide.sv.md#rita-och-anteckna)
- [Beställning](user-guide.sv.md#beställning)
- [Spara och exportera](user-guide.sv.md#spara-och-exportera)
