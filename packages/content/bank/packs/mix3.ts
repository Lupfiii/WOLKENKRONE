import { choice, estimate, open, truefalse } from '../schema.js';

// Batch 4 (2026-11-28): gemischte Erweiterung über alle Kategorien.
export default [
  // Geografie
  choice('geo3-hauptstadt-irland', 'geografie', 1, 'Wie heißt die Hauptstadt Irlands?', ['Dublin', 'Cork', 'Belfast', 'Galway'], 'Durch Dublin fließt der Fluss Liffey.', 'de:Dublin', ['Liffey']),
  choice('geo3-hauptstadt-griechenland', 'geografie', 1, 'Welche Stadt ist die Hauptstadt Griechenlands?', ['Athen', 'Thessaloniki', 'Sparta', 'Patras'], 'Über der Stadt thront die Akropolis.', 'de:Athen', ['Akropolis']),
  choice('geo3-hauptstadt-schweden', 'geografie', 1, 'Wie heißt die Hauptstadt Schwedens?', ['Stockholm', 'Göteborg', 'Malmö', 'Uppsala'], 'Stockholm ist auf 14 Inseln erbaut.', 'de:Stockholm', ['Inseln']),
  choice('geo3-hauptstadt-mexiko', 'geografie', 2, 'Welche Stadt ist die Hauptstadt Mexikos?', ['Mexiko-Stadt', 'Guadalajara', 'Cancún', 'Monterrey'], 'Sie wurde auf den Ruinen der Aztekenhauptstadt Tenochtitlán erbaut.', 'de:Mexiko-Stadt', ['Tenochtitlán']),
  choice('geo3-hauptstadt-chile', 'geografie', 3, 'Wie heißt die Hauptstadt Chiles?', ['Santiago de Chile', 'Valparaíso', 'Lima', 'Montevideo'], 'Chile ist rund 4.300 Kilometer lang, aber im Schnitt nur etwa 180 Kilometer breit.', 'de:Santiago_de_Chile', ['Hauptstadt']),
  choice('geo3-fluss-hamburg', 'geografie', 1, 'An welchem Fluss liegt Hamburg?', ['Elbe', 'Weser', 'Rhein', 'Oder'], 'Der Hamburger Hafen ist einer der größten Europas.', 'de:Hamburg', ['Elbe']),
  choice('geo3-fluss-koeln', 'geografie', 1, 'An welchem Fluss liegt Köln?', ['Rhein', 'Main', 'Mosel', 'Ruhr'], 'Der Kölner Dom steht nur wenige hundert Meter vom Rheinufer entfernt.', 'de:Köln', ['Rhein']),
  choice('geo3-niagara', 'geografie', 2, 'Zwischen welchen beiden Ländern liegen die Niagarafälle?', ['USA und Kanada', 'USA und Mexiko', 'Kanada und Grönland', 'Brasilien und Argentinien'], 'Der kanadische Teil heißt wegen seiner Form Horseshoe Falls.', 'de:Niagarafälle', ['Kanada']),
  truefalse('geo3-tf-kanada-groesser-usa', 'geografie', 3, 'Wahr oder falsch: Kanada ist flächenmäßig größer als die USA.', true, 'Kanada ist nach Russland das zweitgrößte Land der Erde.', 'de:Kanada', ['zweitgrößte']),
  // Geschichte
  choice('ges3-alexander', 'geschichte', 3, 'Welcher makedonische König eroberte ein Reich bis nach Indien?', ['Alexander der Große', 'Philipp II.', 'Dareios III.', 'Hannibal'], 'Alexander starb bereits mit 32 Jahren in Babylon.', 'de:Alexander_der_Große', ['Babylon']),
  choice('ges3-hannibal-elefanten', 'geschichte', 3, 'Welcher Feldherr überquerte mit Elefanten die Alpen?', ['Hannibal', 'Julius Caesar', 'Napoleon', 'Attila'], 'Der Karthager zog 218 v. Chr. gegen Rom.', 'de:Hannibal', ['Elefanten']),
  choice('ges3-wikinger-herkunft', 'geschichte', 2, 'Aus welcher Region stammten die Wikinger?', ['Skandinavien', 'Britische Inseln', 'Baltikum', 'Iberische Halbinsel'], 'Wikinger fuhren bis nach Nordamerika und Konstantinopel.', 'de:Wikinger', ['Skandinavien']),
  choice('ges3-mondlandung-astronauten', 'geschichte', 3, 'Wer betrat 1969 nach Neil Armstrong als Zweiter den Mond?', ['Buzz Aldrin', 'Michael Collins', 'Juri Gagarin', 'John Glenn'], 'Michael Collins blieb in der Kommandokapsel im Mondorbit.', 'de:Buzz_Aldrin', ['Apollo 11']),
  choice('ges3-kalter-krieg', 'geschichte', 3, 'Welche zwei Supermächte standen sich im Kalten Krieg gegenüber?', ['USA und Sowjetunion', 'USA und China', 'Großbritannien und Deutschland', 'Frankreich und Russland'], 'Der Konflikt endete mit dem Zerfall der Sowjetunion 1991.', 'de:Kalter_Krieg', ['Sowjetunion']),
  choice('ges3-mandela', 'geschichte', 3, 'Wie viele Jahre saß Nelson Mandela insgesamt in Haft?', ['27', '10', '5', '40'], '1994 wurde er der erste schwarze Präsident Südafrikas.', 'de:Nelson_Mandela', ['27']),
  open('ges3-open-elisabeth', 'geschichte', 2, 'Welche Königin regierte das Vereinigte Königreich von 1952 bis 2022?', 'Elisabeth II.', ['Elisabeth II', 'Elizabeth II', 'Queen Elizabeth'], 'Mit 70 Jahren auf dem Thron regierte sie länger als jeder andere britische Monarch.', 'de:Elisabeth_II.', ['1952']),
  // Natur
  choice('nat3-elefant-ruessel', 'natur', 1, 'Wozu nutzt ein Elefant seinen Rüssel NICHT?', ['Zum Hören', 'Zum Trinken', 'Zum Riechen', 'Zum Greifen'], 'Der Rüssel ist eine verlängerte Nase mit Zehntausenden Muskeln.', 'de:Elefanten', ['Rüssel']),
  choice('nat3-pandabaer-land', 'natur', 2, 'In welchem Land lebt der Große Panda wild?', ['China', 'Japan', 'Indien', 'Nepal'], 'Seine Nahrung besteht fast nur aus Bambus.', 'de:Großer_Panda', ['China']),
  choice('nat3-kaengurubaby', 'natur', 2, 'Wie heißt ein Känguru-Junges?', ['Joey', 'Kitz', 'Welpe', 'Fohlen'], 'Bei der Geburt ist ein Joey nur etwa so groß wie ein Gummibärchen.', 'de:Kängurus', ['Beutel']),
  choice('nat3-ameise-tragen', 'natur', 3, 'Was können Ameisen im Verhältnis zu ihrem Körpergewicht besonders gut?', ['Ein Vielfaches ihres Gewichts tragen', 'Fliegen', 'Schwimmen', 'Laut rufen'], 'Manche Arten tragen ein Vielfaches ihres eigenen Gewichts.', 'de:Ameisen', ['Gewicht']),
  truefalse('nat3-tf-kartoffel-nachtschatten', 'natur', 3, 'Wahr oder falsch: Kartoffeln gehören zu den Nachtschattengewächsen.', true, 'Grüne Stellen und Keime enthalten das giftige Solanin.', 'de:Kartoffel', ['Solanin']),
  // Weltraum
  choice('all3-mars-farbe', 'weltraum', 1, 'Warum erscheint der Mars rötlich?', ['Wegen Eisenoxid (Rost) im Boden', 'Wegen heißer Lava', 'Wegen roter Wolken', 'Wegen Sonnenreflexion'], 'Eisenoxidhaltiger Staub färbt die Oberfläche.', 'de:Mars_(Planet)', ['Eisenoxid']),
  choice('all3-schwarzes-loch', 'weltraum', 3, 'Was kann der Anziehung eines Schwarzen Lochs ab dem Ereignishorizont nicht mehr entkommen?', ['Nicht einmal Licht', 'Nur Planeten', 'Nur Gas', 'Nur Asteroiden'], '2019 wurde erstmals ein Bild vom Schatten eines Schwarzen Lochs veröffentlicht.', 'de:Schwarzes_Loch', ['Ereignishorizont']),
  choice('all3-sternbild-grosser-wagen', 'weltraum', 3, 'Zu welchem Sternbild gehört der „Große Wagen“?', ['Großer Bär', 'Orion', 'Kassiopeia', 'Kleiner Bär'], 'Über die hinteren Wagensterne findet man den Polarstern.', 'de:Großer_Wagen', ['Großer Bär']),
  estimate('all3-est-erde-sonne-mio-km', 'weltraum', 3, 'Wie viele Millionen Kilometer ist die Erde im Mittel von der Sonne entfernt?', 150, 'Mio. km', [1, 1000], 'Diese Strecke heißt Astronomische Einheit (rund 149,6 Mio. km).', 'de:Astronomische_Einheit', ['149']),
  // Wissenschaft
  choice('wis3-schwerkraft-mond', 'wissenschaft', 3, 'Wie stark ist die Schwerkraft auf dem Mond im Vergleich zur Erde ungefähr?', ['Ein Sechstel', 'Die Hälfte', 'Doppelt so stark', 'Gleich stark'], 'Die Fallbeschleunigung beträgt rund 1,62 m/s² statt 9,81 m/s² – deshalb konnten Astronauten dort große Sprünge machen.', 'de:Mond', ['1,62']),
  choice('wis3-atom', 'wissenschaft', 2, 'Wie heißt das kleinste Teilchen eines chemischen Elements, das noch dessen Eigenschaften hat?', ['Atom', 'Molekül', 'Zelle', 'Kristall'], 'Das Wort kommt vom griechischen „átomos“, unteilbar.', 'de:Atom', ['unteilbar']),
  choice('wis3-atom-kern', 'wissenschaft', 3, 'Woraus besteht ein Atomkern?', ['Protonen und Neutronen', 'Elektronen und Protonen', 'Nur Elektronen', 'Photonen'], 'Die Elektronen bilden die Atomhülle.', 'de:Atomkern', ['Neutronen']),
  truefalse('wis3-tf-licht-schneller-schall', 'wissenschaft', 1, 'Wahr oder falsch: Licht ist schneller als Schall.', true, 'Darum sieht man den Blitz vor dem Donner.', 'de:Gewitter', ['Donner']),
  // Körper
  choice('koe3-schweiss', 'koerper', 2, 'Wozu schwitzt der Mensch?', ['Zur Kühlung des Körpers', 'Zum Entgiften', 'Zum Abnehmen', 'Zum Schutz vor Keimen'], 'Verdunstender Schweiß entzieht der Haut Wärme.', 'de:Schweiß', ['Verdunstung']),
  choice('koe3-lunge-austausch', 'koerper', 3, 'Wie heißen die winzigen Bläschen in der Lunge, in denen der Gasaustausch stattfindet?', ['Lungenbläschen (Alveolen)', 'Bronchien', 'Kapillaren', 'Zotten'], 'Ausgebreitet hätten sie die Fläche einer kleinen Wohnung.', 'de:Lungenbläschen', ['Gasaustausch']),
  choice('koe3-augen-farbsehen', 'koerper', 4, 'Welche Sinneszellen im Auge sind für das Farbsehen zuständig?', ['Zapfen', 'Stäbchen', 'Haarzellen', 'Nervenzellen'], 'Stäbchen ermöglichen das Sehen bei Dämmerung.', 'de:Zapfen_(Auge)', ['Farbsehen']),
  truefalse('koe3-tf-herz-muskel', 'koerper', 1, 'Wahr oder falsch: Das Herz ist ein Muskel.', true, 'Der Herzmuskel arbeitet ein Leben lang ohne Pause.', 'de:Herzmuskulatur', ['Herz']),
  // Technik
  choice('tec3-www-jahr', 'technik', 3, 'In welchem Jahrzehnt wurde das World Wide Web öffentlich zugänglich?', ['In den 1990ern', 'In den 1970ern', 'In den 1980ern', 'In den 2000ern'], 'Am 30. April 1993 gab das CERN die WWW-Technologie frei.', 'de:World_Wide_Web', ['1993']),
  choice('tec3-pixel', 'technik', 2, 'Wie heißt der kleinste Bildpunkt eines digitalen Bildes?', ['Pixel', 'Bit', 'Byte', 'Voxel'], 'Das Wort setzt sich aus „picture“ und „element“ zusammen.', 'de:Pixel', ['picture']),
  choice('tec3-akku-lithium', 'technik', 3, 'Welches Element steckt in den meisten Handy-Akkus?', ['Lithium', 'Blei', 'Nickel', 'Quecksilber'], 'Lithium-Ionen-Akkus sind leicht und speichern viel Energie.', 'de:Lithium-Ionen-Akkumulator', ['Lithium']),
  choice('tec3-transistor', 'technik', 5, 'Welches Bauteil ist der Grundbaustein heutiger Computerchips?', ['Der Transistor', 'Die Glühlampe', 'Der Kondensator allein', 'Die Elektronenröhre'], 'Moderne Prozessoren enthalten Milliarden Transistoren.', 'de:Transistor', ['Halbleiter']),
  // Gaming
  choice('gam3-tetris-erfinder', 'gaming', 4, 'Wer erfand Tetris?', ['Alexei Paschitnow', 'Shigeru Miyamoto', 'Hideo Kojima', 'Nolan Bushnell'], 'Paschitnow programmierte das Spiel 1984 in Moskau.', 'de:Tetris', ['Paschitnow']),
  choice('gam3-wii-sport', 'gaming', 2, 'Welches Spiel lag der Wii-Konsole in vielen Regionen bei?', ['Wii Sports', 'Mario Kart Wii', 'Wii Fit', 'Super Smash Bros. Brawl'], 'Bowling und Tennis wurden zu Wohnzimmer-Klassikern.', 'de:Wii_Sports', ['Wii']),
  choice('gam3-zelda-sword', 'gaming', 4, 'Wie heißt das legendäre Schwert in der Zelda-Reihe?', ['Master-Schwert', 'Excalibur', 'Buster Sword', 'Keyblade'], 'Nur der wahre Held kann es aus dem Stein ziehen.', 'en:Master_Sword', ['Link']),
  truefalse('gam3-tf-game-boy-farbe', 'gaming', 3, 'Wahr oder falsch: Der ursprüngliche Game Boy von 1989 hatte einen Farbbildschirm.', false, 'Er zeigte vier Graustufen auf grünlichem Grund; der Game Boy Color kam 1998.', 'de:Game_Boy', ['Graustufen']),
  // Film
  choice('fil3-herr-ringe-autor', 'film', 2, 'Wer schrieb „Der Herr der Ringe“?', ['J. R. R. Tolkien', 'C. S. Lewis', 'J. K. Rowling', 'George R. R. Martin'], 'Tolkien war Professor für Altenglisch in Oxford.', 'de:J._R._R._Tolkien', ['Oxford']),
  choice('fil3-frodo', 'film', 1, 'Wie heißt der Hobbit, der in „Der Herr der Ringe“ den Ring zerstören soll?', ['Frodo Beutlin', 'Bilbo Beutlin', 'Samweis Gamdschie', 'Gollum'], 'Sein treuer Begleiter ist Samweis Gamdschie.', 'de:Figuren_in_Tolkiens_Welt', ['Frodo']),
  choice('fil3-avatar-mond', 'film', 4, 'Wie heißt der Mond, auf dem „Avatar“ (2009) spielt?', ['Pandora', 'Endor', 'Arrakis', 'LV-426'], 'Die Ureinwohner heißen Na’vi.', 'de:Avatar_–_Aufbruch_nach_Pandora', ['Pandora']),
  choice('fil3-mary-poppins', 'film', 3, 'Womit fliegt Mary Poppins?', ['Mit einem Regenschirm', 'Mit einem Besen', 'Mit einem Teppich', 'Mit einem Ballon'], 'Das Kindermädchen stammt aus den Büchern von P. L. Travers.', 'de:Mary_Poppins_(Film)', ['Regenschirm']),
  truefalse('fil3-tf-tom-jerry', 'film', 2, 'Wahr oder falsch: In „Tom und Jerry“ ist Tom die Maus.', false, 'Tom ist der Kater, Jerry die Maus.', 'de:Tom_und_Jerry', ['Kater']),
  // Musik
  choice('mus3-oper-carmen', 'musik', 4, 'Wer komponierte die Oper „Carmen“?', ['Georges Bizet', 'Giuseppe Verdi', 'Giacomo Puccini', 'Richard Wagner'], 'Die Uraufführung 1875 in Paris war zunächst kein Erfolg.', 'de:Carmen_(Oper)', ['Bizet']),
  choice('mus3-trommel-familie', 'musik', 2, 'Zu welcher Instrumentengruppe gehört die Pauke?', ['Schlaginstrumente', 'Blechblasinstrumente', 'Streichinstrumente', 'Zupfinstrumente'], 'Pauken lassen sich auf bestimmte Tonhöhen stimmen.', 'de:Pauke', ['Schlaginstrument']),
  choice('mus3-michael-jackson-album', 'musik', 3, 'Welches Michael-Jackson-Album gilt als meistverkauftes Album aller Zeiten?', ['Thriller', 'Bad', 'Dangerous', 'Off the Wall'], 'Es erschien 1982.', 'de:Thriller_(Album)', ['meistverkaufte']),
  truefalse('mus3-tf-beethoven-deutscher', 'musik', 2, 'Wahr oder falsch: Ludwig van Beethoven wurde in Bonn geboren.', true, 'Sein Geburtshaus in Bonn ist heute ein Museum.', 'de:Ludwig_van_Beethoven', ['Bonn']),
  // Sport
  choice('spo3-tennis-grand-slam', 'sport', 3, 'Welches Grand-Slam-Turnier wird auf Sand gespielt?', ['French Open', 'Wimbledon', 'US Open', 'Australian Open'], 'Gespielt wird im Stade Roland Garros in Paris.', 'de:French_Open', ['Sand']),
  choice('spo3-rugby-ball', 'sport', 2, 'Welche Form hat ein Rugbyball?', ['Oval', 'Rund', 'Würfelförmig', 'Scheibenförmig'], 'Die Form macht Sprünge des Balls schwer vorhersehbar.', 'de:Rugby', ['oval']),
  choice('spo3-boxen-runde', 'sport', 3, 'Wie heißt die Kampffläche beim Boxen, obwohl sie viereckig ist?', ['Ring', 'Arena', 'Matte', 'Feld'], 'Früher kämpfte man in einem Kreis aus Zuschauern.', 'de:Boxring', ['Ring']),
  estimate('spo3-est-eishockey-spieler', 'sport', 5, 'Wie viele Spieler hat eine Mannschaft beim Eishockey gleichzeitig auf dem Eis (inklusive Torwart)?', 6, 'Spieler', [1, 20], 'Fünf Feldspieler und ein Torwart.', 'de:Eishockey', ['Torwart']),
  // Essen
  choice('ess3-wasabi', 'essen', 3, 'Aus welchem Teil der Pflanze wird echter Wasabi gerieben?', ['Aus dem Wurzelstock', 'Aus den Blättern', 'Aus den Samen', 'Aus den Blüten'], 'Echter Wasabi ist teuer; meist wird gefärbter Meerrettich serviert.', 'de:Wasabi', ['Meerrettich']),
  choice('ess3-popcorn', 'essen', 1, 'Aus welchem Getreide wird Popcorn gemacht?', ['Mais', 'Weizen', 'Reis', 'Hafer'], 'Wasser im Korn verdampft und lässt es platzen.', 'de:Popcorn', ['Mais']),
  choice('ess3-reis-sushi', 'essen', 2, 'Womit wird Sushi-Reis typischerweise gewürzt?', ['Reisessig', 'Sojasauce', 'Wasabi', 'Sesamöl'], 'Dazu kommen meist Zucker und Salz.', 'de:Sushi', ['Essig']),
  truefalse('ess3-tf-avocado-baum', 'essen', 2, 'Wahr oder falsch: Avocados wachsen an Bäumen.', true, 'Avocadobäume können über 20 Meter hoch werden.', 'de:Avocado', ['Baum']),
  // Kunst & Literatur
  choice('kun3-goethe-stadt', 'kunst', 3, 'In welcher Stadt wurde Johann Wolfgang von Goethe geboren?', ['Frankfurt am Main', 'Weimar', 'Leipzig', 'Berlin'], 'Sein Geburtshaus am Großen Hirschgraben ist heute ein Museum.', 'de:Johann_Wolfgang_von_Goethe', ['Frankfurt']),
  choice('kun3-schiller-glocke', 'kunst', 4, 'Welcher Dichter schrieb „Die Glocke“ und „Wilhelm Tell“?', ['Friedrich Schiller', 'Goethe', 'Heinrich Heine', 'Lessing'], 'Schiller und Goethe stehen gemeinsam als Denkmal in Weimar.', 'de:Friedrich_Schiller', ['Wilhelm Tell']),
  choice('kun3-rembrandt-land', 'kunst', 2, 'Aus welchem Land stammte der Maler Rembrandt?', ['Niederlande', 'Belgien', 'Deutschland', 'Spanien'], 'Er lebte und arbeitete vor allem in Amsterdam.', 'de:Rembrandt_van_Rijn', ['Amsterdam']),
  truefalse('kun3-tf-picasso-spanier', 'kunst', 2, 'Wahr oder falsch: Pablo Picasso war Spanier.', true, 'Er wurde 1881 in Málaga geboren und lebte lange in Frankreich.', 'de:Pablo_Picasso', ['Málaga']),
  // Mythologie
  choice('myt3-amor', 'mythologie', 2, 'Mit welcher Waffe weckt der Liebesgott Amor Liebe?', ['Pfeil und Bogen', 'Speer', 'Schwert', 'Zauberstab'], 'Im Griechischen heißt er Eros.', 'en:Cupid', ['bow']),
  choice('myt3-hera', 'mythologie', 3, 'Wer ist in der griechischen Mythologie die Ehefrau des Zeus?', ['Hera', 'Athene', 'Aphrodite', 'Demeter'], 'Hera wachte über Ehe und Familie.', 'de:Hera', ['Zeus']),
  choice('myt3-walkueren', 'mythologie', 3, 'Wer bringt in der nordischen Mythologie gefallene Krieger nach Walhall?', ['Die Walküren', 'Die Nornen', 'Die Riesen', 'Die Zwerge'], 'Richard Wagners „Walkürenritt“ ist weltbekannt.', 'de:Walküre', ['Walhall']),
  // Sprache
  choice('spr3-carpe-diem', 'sprache', 3, 'Was bedeutet das lateinische „carpe diem“?', ['Nutze den Tag', 'Ich kam, sah und siegte', 'Im Wein liegt Wahrheit', 'Der Würfel ist gefallen'], 'Das Zitat stammt vom römischen Dichter Horaz.', 'de:Carpe_diem', ['Horaz']),
  choice('spr3-veni-vidi-vici', 'sprache', 3, 'Wem wird der Ausspruch „Veni, vidi, vici“ zugeschrieben?', ['Julius Caesar', 'Augustus', 'Cicero', 'Nero'], 'Er meldete damit 47 v. Chr. einen schnellen Sieg.', 'de:Veni,_vidi,_vici', ['Caesar']),
  // Logik
  choice('log3-wahrscheinlichkeit-muenze', 'logik', 2, 'Wie groß ist die Wahrscheinlichkeit, mit einer fairen Münze Kopf zu werfen?', ['50 %', '25 %', '75 %', '100 %'], 'Jeder Wurf ist unabhängig vom vorherigen.', 'de:Münzwurf', ['Wahrscheinlichkeit']),
  choice('log3-oktagon', 'logik', 2, 'Wie viele Ecken hat ein Achteck?', ['8', '6', '10', '12'], 'Stoppschilder haben die Form eines Achtecks.', 'de:Achteck', ['Stoppschild']),
  estimate('log3-est-minuten-tag', 'logik', 3, 'Wie viele Minuten hat ein Tag?', 1440, 'min', [0, 5000], '24 Stunden × 60 Minuten.', 'de:Tag', ['1440']),
  // Kurioses
  choice('kur3-kaugummi-baum', 'kurioses', 4, 'Woraus wurde Kaugummi ursprünglich hergestellt?', ['Aus Baumsaft (Chicle)', 'Aus Gummireifen', 'Aus Zuckerrüben', 'Aus Fischgelatine'], 'Chicle stammt aus dem Breiapfelbaum Mittelamerikas.', 'de:Kaugummi', ['Chicle']),
  choice('kur3-eiscreme-kopfschmerz', 'kurioses', 3, 'Was löst kalte Eiscreme manchmal beim schnellen Essen aus?', ['Kurzen Kopfschmerz', 'Schluckauf', 'Niesen', 'Gänsehaut am Rücken'], 'Fachleute sprechen vom Kältekopfschmerz.', 'de:Kältekopfschmerz', ['Eis']),
  truefalse('kur3-tf-regenbogen-kreis', 'kurioses', 3, 'Wahr oder falsch: Ein Regenbogen ist eigentlich ein Kreis.', true, 'Vom Boden aus sieht man nur einen Bogen; aus einem Flugzeug kann man manchmal den ganzen Kreis sehen.', 'de:Regenbogen', ['Kreis']),
  // Feste
  choice('fes3-erntedank', 'feste', 3, 'Wann wird in Deutschland traditionell Erntedank gefeiert?', ['Am ersten Sonntag im Oktober', 'Am 1. Mai', 'Am 24. Juni', 'Am 11. November'], 'Kirchen werden dann mit Früchten und Getreide geschmückt.', 'de:Erntedankfest', ['Oktober']),
  choice('fes3-valentinstag', 'feste', 1, 'An welchem Tag ist Valentinstag?', ['14. Februar', '14. März', '1. Februar', '29. Februar'], 'Der Tag geht auf den heiligen Valentin zurück.', 'de:Valentinstag', ['14. Februar']),
  // Bauwerke
  choice('bau3-pisa-material', 'bauwerke', 4, 'Warum neigt sich der Schiefe Turm von Pisa?', ['Der Boden darunter ist zu weich', 'Er wurde absichtlich schief gebaut', 'Ein Erdbeben verschob ihn', 'Ein Blitz traf das Fundament'], 'Die Neigung begann schon während der Bauzeit im 12. Jahrhundert.', 'de:Schiefer_Turm_von_Pisa', ['Boden']),
  choice('bau3-chinesische-mauer-zweck', 'bauwerke', 2, 'Wozu wurde die Chinesische Mauer hauptsächlich gebaut?', ['Zum Schutz vor Angriffen aus dem Norden', 'Als Straße für Händler', 'Gegen Hochwasser', 'Als Grenze für Bauern'], 'Sie entstand über viele Jahrhunderte in Abschnitten, unter anderem gegen die Xiongnu aus dem Norden.', 'de:Chinesische_Mauer', ['Xiongnu']),
  // Allgemeinwissen
  choice('agw3-waehrung-uk', 'allgemeinwissen', 1, 'Wie heißt die Währung des Vereinigten Königreichs?', ['Pfund Sterling', 'Euro', 'Dollar', 'Krone'], 'Das Pfund ist die älteste noch verwendete Währung der Welt.', 'de:Pfund_Sterling', ['Währung']),
  choice('agw3-un-mitglieder', 'allgemeinwissen', 4, 'Wie viele Mitgliedstaaten haben die Vereinten Nationen (Stand 2025)?', ['193', '150', '206', '120'], 'Jüngstes Mitglied ist seit 2011 der Südsudan.', 'de:Vereinte_Nationen', ['193'], { asOf: '2025' }),
  truefalse('agw3-tf-eu-mitglieder', 'allgemeinwissen', 3, 'Wahr oder falsch: Die Schweiz ist Mitglied der Europäischen Union.', false, 'Die Schweiz ist über bilaterale Verträge eng mit der EU verbunden, aber kein Mitglied.', 'de:Schweiz', ['Europäischen Union']),
  choice('geo3-hauptstadt-daenemark', 'geografie', 1, 'Wie heißt die Hauptstadt Dänemarks?', ['Kopenhagen', 'Aarhus', 'Odense', 'Aalborg'], 'Die Bronzefigur der Kleinen Meerjungfrau ist ihr Wahrzeichen.', 'de:Kopenhagen', ['Hauptstadt']),
  choice('geo3-hauptstadt-finnland', 'geografie', 2, 'Welche Stadt ist die Hauptstadt Finnlands?', ['Helsinki', 'Turku', 'Tampere', 'Oulu'], 'Helsinki liegt am Finnischen Meerbusen der Ostsee.', 'de:Helsinki', ['Hauptstadt']),
  choice('nat3-igel-winter', 'natur', 1, 'Was macht der Igel im Winter?', ['Er hält Winterschlaf', 'Er zieht in den Süden', 'Er bleibt aktiv', 'Er gräbt sich im Wasser ein'], 'Dabei sinkt seine Körpertemperatur stark ab.', 'de:Braunbrustigel', ['Winterschlaf']),
  choice('all3-abendstern', 'weltraum', 3, 'Welcher Planet wird oft „Abendstern“ oder „Morgenstern“ genannt?', ['Venus', 'Mars', 'Jupiter', 'Merkur'], 'Nach dem Mond ist die Venus das hellste Objekt am Nachthimmel.', 'de:Venus_(Planet)', ['Abendstern']),
  choice('spo3-winterspiele-2026', 'sport', 3, 'Wo finden die Olympischen Winterspiele 2026 statt?', ['Mailand und Cortina d’Ampezzo', 'Oslo', 'München', 'Salt Lake City'], 'Erstmals tragen zwei Städte gemeinsam offiziell den Namen der Spiele.', 'de:Olympische_Winterspiele_2026', ['Cortina']),
  choice('mus3-hendrix', 'musik', 4, 'Welcher Gitarrist zündete 1967 beim Monterey Pop Festival seine Gitarre an?', ['Jimi Hendrix', 'Eric Clapton', 'Jimmy Page', 'Pete Townshend'], 'Hendrix gilt vielen als einflussreichster E-Gitarrist der Rockgeschichte.', 'de:Jimi_Hendrix', ['Monterey']),
  choice('fil3-hogwarts-gleis', 'film', 2, 'Von welchem Gleis fährt der Hogwarts-Express in London ab?', ['Gleis 9¾', 'Gleis 7½', 'Gleis 13', 'Gleis 1'], 'Man erreicht es, indem man durch eine Absperrung am Bahnhof King’s Cross läuft.', 'en:Hogwarts_Express', ['King']),
  choice('kun3-anne-frank', 'kunst', 3, 'In welcher Stadt schrieb Anne Frank ihr Tagebuch im Versteck?', ['Amsterdam', 'Frankfurt am Main', 'Berlin', 'Brüssel'], 'Das Hinterhaus an der Prinsengracht ist heute ein Museum.', 'de:Anne_Frank', ['Amsterdam']),
  choice('tec3-sms-zeichen', 'technik', 3, 'Wie viele Zeichen durfte eine klassische SMS höchstens haben?', ['160', '140', '100', '255'], 'Die Grenze stammt aus den Mobilfunkstandards der 1980er-Jahre.', 'de:Short_Message_Service', ['160']),
];
