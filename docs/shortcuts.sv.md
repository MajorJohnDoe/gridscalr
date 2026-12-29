# Kortkommandon

På macOS använder du `Cmd` där `Ctrl` visas, förutom för växlingen mellan öppna
sidflikar: `Ctrl+Tab` och `Ctrl+Shift+Tab` behåller `Ctrl` där eftersom
`Cmd+Tab` tillhör systemet. Referensen i appen finns från **Hjälp →
Kortkommandon** eller genom att trycka `?`.

I en **Endast visning**-session ignoreras kortkommandon som skulle ändra
projektet: andra verktyg än Markera och Panorera, ångra/gör om, klipp ut,
klistra in, duplicera, ta bort, byta namn och småförflyttningar. Navigering,
sökning, zoom, export och Spara en kopia fungerar fortfarande.

## Verktyg

| Åtgärd            | Kortkommando |
| ----------------- | ------------ |
| Markera           | `V`          |
| Panorera          | `H`          |
| Kalibrera         | `K`          |
| Längd             | `L`          |
| Area              | `A`          |
| Räkna             | `C`          |
| Radie             | `Q`          |
| Diameter          | `W`          |
| Båge              | `Z`          |
| Vinkel            | `E`          |
| Lutning           | `J`          |
| Volym             | `M`          |
| Penna             | `P`          |
| Linje             | `I`          |
| Pil               | `U`          |
| Rektangel         | `R`          |
| Ellips            | `O`          |
| Överstrykning     | `G`          |
| Textanteckning    | `T`          |
| Textruta          | `Shift+T`    |
| Rör / kanal       | `F`          |
| Revideringsmoln   | `D`          |
| Anrop             | `N`          |
| Stämpel           | `S`          |
| Revideringstriangel | `Y`        |
| Symbolbibliotek   | `B`          |

## Rita och redigera

| Åtgärd                                                        | Kortkommando                                    |
| ------------------------------------------------------------- | ----------------------------------------------- |
| Avsluta aktuell form                                          | `Enter` eller dubbelklicka                         |
| Avbryt utkast / rensa markering / återgå till Markera         | `Esc`                                           |
| Ta bort markering eller ta bort sista punkten                 | `Delete` eller `Backspace`                         |
| Lägg till eller ta bort markeringar från markeringen          | `Shift` / `Ctrl` / `Cmd` + klick, eller markera genom att dra en ram |
| Småförflytta markerat objekt                                  | Piltangenterna                                      |
| Småförflytta med 10 skärmpixlar                               | `Shift` + Piltangenterna                            |
| Byt namn på markerad markering                                | `F2`                                            |
| Byt namn på projektet                                         | `F2` med ingenting markerat, eller dubbelklicka på projektnamnet |
| Redigera markerad text eller mätetikett                       | Dubbelklicka med verktyget Markera eller Text           |
| Kopiera / klipp ut / klistra in markeringar                   | `Ctrl+C` / `Ctrl+X` / `Ctrl+V`                  |
| Klistra in en bild från urklipp                               | `Ctrl+V` när urklipp innehåller en bild  |
| Duplicera markering                                           | `Ctrl+D`                                        |
| Lås / lås upp markering                                       | Kontextmeny eller Egenskaper                      |
| Dölj / visa markering                                         | Kontextmeny eller Egenskaper                      |

## Arbetsytslistor

Sidor-, Lager- och Markeringslistorna delar en interaktionsmodell:

- en rad fokuseras med `Tab` och navigeras sedan igenom med `ArrowUp` /
  `ArrowDown`, `Home` och `End`;
- `Ctrl` / `Cmd` + klick växlar en rad i markeringen och `Shift` + klick
  markerar intervallet från ankarpunkten;
- `Shift+F10` eller menyknappen öppnar radmenyn, och `F2` byter namn där
  listan stöder namnbyte direkt i raden;
- en markerad rad dras i dess grepp-handtag, och en släpplinje visar var den
  landar; `Alt` + `ArrowUp` / `ArrowDown` flyttar den utan pekare, `Alt` +
  `Home` / `End` flyttar den till början eller slutet av dess syskon.
  Lagerpanelen lägger till ett träd: släpp i mitten av en rad för att nästla,
  och använd `Alt` + `ArrowRight` / `Alt` + `ArrowLeft` för att nästla det
  fokuserade lagret eller flytta det ur dess grupp. Varje flyttning tillkännages
  för skärmläsare och är ett ångrasteg.

Markeringstabellen är sorterad och grupperad snarare än användarordnad, så den
följer konventionerna för fokus, markering, filter och fällning men har inget
draghandtag eller någon släpplinje.

## Panelen Sidor

| Åtgärd                                                             | Kortkommando |
| ------------------------------------------------------------------ | ------------ |
| Öppna sidmenyn                                                     | `Shift+F10` eller menyknappen |
| Flytta fokus mellan sidkort                                        | `ArrowUp` / `ArrowDown` / `Home` / `End` |
| Markera en sida                                                    | Klicka, eller `Shift` + klick för ett intervall |
| Lägg till eller ta bort en sida från markeringen                   | `Ctrl` / `Cmd` + click |
| Flytta de markerade sidorna uppåt / nedåt                          | `Alt+Up` / `Alt+Down` |
| Flytta de markerade sidorna till början / slutet                   | `Alt+Home` / `Alt+End` |
| Flytta de markerade sidorna med musen                              | Dra ett markerat kort eller dess grepp till släpplinjen |
| Infoga en sida före / efter aktuell sida                           | `Alt+PageUp` / `Alt+PageDown` |
| Flytta aktuell sida till en annan position                         | `Alt+Shift+M` |
| Duplicera de markerade sidorna med alternativ                      | `Alt+Shift+D` |
| Ta bort de markerade sidorna                                       | `Alt+Shift+Delete` |
| Byt namn på en sida                                                 | Dubbelklicka på sidtiteln |

Sidmenyn och sidgenvägarna verkar på markeringen i Sidor-panelen när den
innehåller levande sidor, och annars på aktuell sida. Infogning och flyttning
är vardera ett ångrasteg; en massduplicering är ett ångrasteg; borttagning
bekräftas, är explicit och kan inte ångras. Att dra ett kort som är en del av
en markering med flera sidor flyttar hela markeringen. En släppning som korsar
in i ett annat källdokument visar dokumentnamnet på släpplinjen. Varje släppning
skriver en återställningskontrollpunkt. `Alt` + `Shift` + `M`, `D` och `Delete`
följer alla markeringen. Ett `Shift`-intervall håller sig inom det monterade
sidfönstret.

## Panelen Lager

| Åtgärd                                                                 | Kortkommando |
| ---------------------------------------------------------------------- | ------------ |
| Öppna lagermenyn                                                       | `Shift+F10` eller menyknappen |
| Flytta fokus mellan lager                                              | `ArrowUp` / `ArrowDown` / `Home` / `End` |
| Byt namn på det fokuserade lagret                                      | `F2`, eller dubbelklicka på dess namn |
| Gör det fokuserade lagret till mållager                                | `Enter` eller `Space` |
| Öppna eller stäng den fokuserade gruppen                               | `ArrowRight` / `ArrowLeft` |
| Flytta lagret uppåt / nedåt bland dess syskon                          | `Alt+Up` / `Alt+Down` |
| Flytta lagret till första / sista syskonet                             | `Alt+Home` / `Alt+End` |
| Nästla det fokuserade lagret under lagret ovanför                      | `Alt+Right` |
| Flytta det fokuserade lagret ur dess grupp                             | `Alt+Left` |
| Flytta lagret med musen                                                | Dra lagerraden eller dess grepp till släpplinjen; släpp i mitten av en rad för att nästla |
| Markera en hel lagerrad                                                | Klicka, `Ctrl` / `Cmd` + klick eller `Shift` + klick |
| Lägg till eller ta bort ett objekt från markeringen                    | `Ctrl` / `Cmd` + click |
| Markera ett intervall av objekt                                        | `Shift` + click |

Lagerflyttning håller sig inom lagrets eget slags grupp: ritlager och mätlager
behåller sina separata staplar, och ett ritlager kan aldrig bli förälder till
ett mätlager. En släpplinje visar var raden landar; att släppa i mitten av en
annan rad av samma slag nästlar den där och visar målgruppen markerad. Nästling
och flyttning är vardera ett ångrasteg. Sökfältet avgränsar listan utan att
ändra ordningen; en filtrerad dragning behåller lagren den inte visade på deras
befintliga platser, och en sökning öppnar förfadersvägen för varje träff.

Att dra en objektrad till en lagerrad av samma slag flyttar objektet dit som
ett ångrasteg. Ett giltigt mål markeras och visar **Flytta hit**, medan ett
ritlager eller låst lager avvisar släppet och anger orsaken; ett dolt mål
märks som dolt. Låsta objekt kan inte dras och `Esc` avbryter. Objektmenyns
undermeny **Flytta till lager** (`Shift+F10` eller menyknappen på objektraden)
är tangentbordsvägen.

## Panelen Markeringar

| Åtgärd                                          | Kortkommando |
| ----------------------------------------------- | ------------ |
| Öppna panelen                                   | `Ctrl+L`     |
| Flytta fokus mellan rader                       | `ArrowUp` / `ArrowDown` / `Home` / `End` |
| Markera en rad                                  | Klicka, eller `Shift` + klick för ett intervall |
| Lägg till eller ta bort en rad från markeringen | `Ctrl` / `Cmd` + click |
| Öppna radmenyn                                  | `Shift+F10` eller menyknappen |
| Byt namn på den fokuserade markeringen          | `F2`         |
| Gå till den fokuserade markeringen              | `Enter` eller `Space` |

## Visa och navigera

| Åtgärd                          | Kortkommando |
| ------------------------------- | ------------ |
| Panorera tillfälligt            | Håll `Space` och dra |
| Zooma                           | `Ctrl` + mushjul, nypning på styrplattan, `Ctrl++` / `Ctrl+-` |
| Anpassa sida                    | `Ctrl+0` |
| Verklig storlek                 | `Ctrl+1` |
| Föregående / nästa sida         | `PageUp` / `PageDown` |
| Växla öppen sidflik             | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| Växla vänster sidopanel         | `Ctrl+\` |
| Växla panelen Egenskaper        | `Ctrl+Shift+\` |
| Öppna Markeringslistan          | `Ctrl+L` |
| Växla referensvy                | `Ctrl+Shift+2` |
| Sök ritningstext                | `Ctrl+Shift+F` |
| Öppna mängdningsarbetsytan      | `Ctrl+Alt+W` |
| Öppna Beställning               | `Ctrl+Alt+Q` |
| Öppna Mängdning                 | `Ctrl+Alt+S` |
| Öppna utrymmesregistret         | `Ctrl+Alt+R` |
| Öppna verktygslådan             | `Ctrl+Alt+T` |

`Ctrl+Alt+W` öppnar mängdningsarbetsytan. `Ctrl+Alt+Q` och `Ctrl+Alt+R` öppnar arbetsytans vyer Beställning och Utrymmen; de äldre menyvalen **Visa → Beställning…** och **Visa → Utrymmen…** är alias till samma vyer. `Ctrl+Alt+S` växlar fortfarande Mängdning-fliken i dockan i ritningen.

Ett hjul över raden **Öppna** rullar flikarna i sidled; ett horisontellt hjul
eller `Shift`+hjul rullar direkt. Hjulet zoomar eller panorerar aldrig
ritningen.

## Verktygslådan

| Åtgärd | Kortkommando |
| --- | --- |
| Öppna eller stäng verktygslådan | `Ctrl+Alt+T` |
| Flytta fokus mellan setknapparna | `ArrowUp` / `ArrowDown` |
| Ordna det valda egna setet | `Alt+Up` / `Alt+Down` |
| Flytta fokus mellan verktygsrutorna | Piltangenter, `Home` / `End` |
| Aktivera eller placera den fokuserade rutan | `Enter` eller `Space` |
| Öppna ruttmenyn | `Shift+F10` eller menyknappen |
| Avbryt det aktiverade verktyget eller stäng panelen | `Esc` |

## Projekt och fil

| Åtgärd             | Kortkommando |
| ------------------ | ------------ |
| Nytt projekt       | `Ctrl+N` |
| Öppna ritning      | `Ctrl+O` |
| Öppna projekt      | `Ctrl+Shift+O` |
| Spara              | `Ctrl+S` |
| Spara som          | `Ctrl+Shift+S` |
| Exportmeny         | `Ctrl+E` |
| Projektinställningar | `Ctrl+,` |
| Avsluta            | `Ctrl+Q` |
| Ångra              | `Ctrl+Z` |
| Gör om             | `Ctrl+Shift+Z` eller `Ctrl+Y` |

## Hjälp

| Åtgärd              | Kortkommando |
| ------------------- | ------------ |
| Arbetsflöden        | `Help → Workflows` |
| Användarguide       | `F1` |
| Kortkommandon       | `?` |
| Om GridScalr        | `Help → About GridScalr` |

## Menyåtkomst

Menyn stödjer musen och tangentbordet:

- Klicka på ett menynamn för att öppna den.
- Använd `Left` / `Right` för att flytta mellan öppna menyer.
- Använd `Up` / `Down` för att flytta mellan objekt.
- Tryck `Enter` eller `Space` för att aktivera ett objekt.
- Tryck `Esc` för att stänga menyn.
