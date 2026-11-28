import { choice, estimate, truefalse } from '../schema.js';

// Erweiterung Mathe & Logik (Batch 2026-11-28).
export default [
  choice('log2-rechter-winkel', 'logik', 1, 'Wie viel Grad hat ein rechter Winkel?', ['90°', '45°', '180°', '60°'], 'Zwei rechte Winkel ergeben zusammen einen gestreckten Winkel von 180°.', 'de:Rechter_Winkel', ['90']),
  choice('log2-roemisch-xiv', 'logik', 2, 'Welche Zahl ist XIV?', ['14', '16', '9', '41'], 'Steht ein kleineres Zeichen vor einem größeren, wird es abgezogen: IV = 4.', 'de:Römische_Zahlschrift', ['Subtraktionsregel']),
  choice('log2-wurzel-144', 'logik', 1, 'Was ist die Quadratwurzel aus 144?', ['12', '14', '11', '16'], '12 × 12 = 144 – ein „Gros“.', 'de:Quadratzahl', ['144']),
  choice('log2-primzahl-erkennen', 'logik', 2, 'Welche dieser Zahlen ist eine Primzahl?', ['17', '21', '27', '33'], 'Eine Primzahl ist nur durch 1 und sich selbst teilbar.', 'de:Primzahl', ['17']),
  choice('log2-sechseck-winkel', 'logik', 4, 'Wie groß ist die Winkelsumme in einem Viereck?', ['360°', '180°', '540°', '720°'], 'Jedes Viereck lässt sich in zwei Dreiecke zerlegen: 2 × 180°.', 'de:Viereck', ['360']),
  choice('log2-wuerfel-flaechen', 'logik', 1, 'Wie viele Flächen hat ein Würfel?', ['6', '4', '8', '12'], 'Ein Würfel hat 6 Flächen, 12 Kanten und 8 Ecken.', 'de:Würfel_(Geometrie)', ['Ecken']),
  choice('log2-wuerfel-kanten', 'logik', 3, 'Wie viele Kanten hat ein Würfel?', ['12', '6', '8', '10'], 'Eulers Polyedersatz: Ecken − Kanten + Flächen = 2, also 8 − 12 + 6 = 2.', 'de:Würfel_(Geometrie)', ['12']),
  choice('log2-dutzend', 'logik', 1, 'Wie viele Stück sind ein Dutzend?', ['12', '10', '20', '6'], 'Zwölf Dutzend ergeben ein Gros.', 'de:Dutzend', ['zwölf']),
  choice('log2-prozent-halb', 'logik', 1, 'Wie viel Prozent sind die Hälfte?', ['50 %', '25 %', '75 %', '100 %'], '„Prozent“ heißt wörtlich „von Hundert“.', 'de:Prozent', ['Hundert']),
  choice('log2-binaer-10', 'logik', 4, 'Welche Dezimalzahl wird im Binärsystem als 1010 geschrieben?', ['10', '5', '12', '1010'], '1×8 + 0×4 + 1×2 + 0×1 = 10.', 'de:Dualsystem', ['Dualsystem']),
  choice('log2-pi-tag', 'logik', 3, 'An welchem Datum wird in vielen Ländern der „Pi-Tag“ gefeiert?', ['14. März', '3. Januar', '31. April', '22. Juli'], 'In US-Schreibweise 3/14 – wie 3,14.', 'de:Pi-Tag', ['14. März']),
  choice('log2-kreis-flaeche', 'logik', 3, 'Wie berechnet man den Flächeninhalt eines Kreises?', ['π · r²', '2 · π · r', 'π · d', 'r²'], '2 · π · r ist dagegen der Umfang.', 'de:Kreis', ['Flächeninhalt']),
  choice('log2-turm-hanoi', 'logik', 5, 'Wie viele Züge braucht man mindestens für die „Türme von Hanoi“ mit 3 Scheiben?', ['7', '3', '5', '9'], 'Allgemein sind es 2ⁿ − 1 Züge bei n Scheiben.', 'de:Türme_von_Hanoi', ['2^n']),
  choice('log2-kgv-1-6', 'logik', 4, 'Welche Zahl ist durch alle Zahlen von 1 bis 6 teilbar und die kleinste solche Zahl?', ['60', '30', '120', '36'], 'Das ist das kleinste gemeinsame Vielfache von 1 bis 6.', 'de:Kleinstes_gemeinsames_Vielfaches', ['Vielfache']),
  choice('log2-schaltjahr-regel', 'logik', 4, 'Welches dieser Jahre war KEIN Schaltjahr?', ['1900', '2000', '1996', '2024'], 'Volle Jahrhunderte sind nur Schaltjahre, wenn sie durch 400 teilbar sind.', 'de:Schaltjahr', ['400']),
  choice('log2-stunden-woche', 'logik', 2, 'Wie viele Stunden hat eine Woche?', ['168', '144', '172', '120'], '7 × 24 = 168.', 'de:Woche', ['sieben']),
  choice('log2-dreieck-gleichseitig', 'logik', 3, 'Wie groß ist jeder Winkel in einem gleichseitigen Dreieck?', ['60°', '90°', '45°', '120°'], '180° geteilt durch drei gleiche Winkel.', 'de:Gleichseitiges_Dreieck', ['60']),
  choice('log2-zahl-googol', 'logik', 4, 'Wie viele Nullen hat ein „Googol“?', ['100', '10', '1000', '1 Million'], 'Der Firmenname Google spielt auf diese Zahl an.', 'de:Googol', ['10^{100}']),
  truefalse('log2-tf-null-durch', 'logik', 3, 'Wahr oder falsch: Man darf in der Mathematik durch Null teilen.', false, 'Die Division durch Null ist nicht definiert.', 'de:Division_durch_null', ['undefiniert']),
  truefalse('log2-tf-quadrat-rechteck', 'logik', 2, 'Wahr oder falsch: Jedes Quadrat ist auch ein Rechteck.', true, 'Ein Quadrat ist ein Rechteck mit vier gleich langen Seiten.', 'de:Quadrat', ['Rechteck']),
  estimate('log2-est-sekunden-stunde', 'logik', 2, 'Wie viele Sekunden hat eine Stunde?', 3600, 's', [0, 10000], '60 Minuten × 60 Sekunden.', 'de:Stunde', ['3600']),
  estimate('log2-est-quersumme', 'logik', 3, 'Wie groß ist die Summe aller Zahlen von 1 bis 100?', 5050, '', [0, 20000], 'Der junge Carl Friedrich Gauß soll den Trick gefunden haben: 50 Paare mit der Summe 101.', 'de:Gaußsche_Summenformel', ['5050']),
];
