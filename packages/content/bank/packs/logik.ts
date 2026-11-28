import { choice, estimate, open, truefalse } from '../schema.js';

export default [
  choice('log-pi', 'logik', 2, 'Wie lauten die ersten Stellen der Kreiszahl π?', ['3,14159', '3,41592', '3,12345', '3,16227'], 'π ist irrational – seine Nachkommastellen enden nie und wiederholen sich nicht.', 'de:Kreiszahl', ['3,14159']),
  choice('log-primzahl-kleinste', 'logik', 2, 'Welche ist die kleinste Primzahl?', ['2', '1', '3', '0'], 'Die 1 gilt per Definition nicht als Primzahl; 2 ist die einzige gerade Primzahl.', 'de:Primzahl', ['gerade']),
  choice('log-sechseck', 'logik', 1, 'Wie viele Seiten hat ein Sechseck?', ['Sechs', 'Fünf', 'Acht', 'Sieben'], 'Bienenwaben bestehen aus regelmäßigen Sechsecken.', 'de:Sechseck', ['sechs']),
  choice('log-winkelsumme', 'logik', 2, 'Wie groß ist die Winkelsumme in einem ebenen Dreieck?', ['180°', '90°', '360°', '270°'], 'Auf einer Kugeloberfläche wäre sie größer als 180°.', 'de:Dreieck', ['180']),
  choice('log-roemisch-m', 'logik', 2, 'Welchen Wert hat die römische Zahl M?', ['1000', '500', '100', '50'], 'I=1, V=5, X=10, L=50, C=100, D=500, M=1000.', 'de:Römische_Zahlschrift', ['1000']),
  choice('log-roemisch-mmxxv', 'logik', 3, 'Welche Jahreszahl ist MMXXV?', ['2025', '2015', '1025', '2050'], 'MM = 2000, XX = 20, V = 5.', 'de:Römische_Zahlschrift', ['MM']),
  choice('log-fibonacci', 'logik', 3, 'Welche Zahl folgt in der Fibonacci-Folge 1, 1, 2, 3, 5, 8, …?', ['13', '11', '12', '16'], 'Jede Zahl ist die Summe der beiden vorherigen.', 'de:Fibonacci-Folge', ['13']),
  choice('log-null-erfindung', 'logik', 4, 'Aus welcher Kultur stammt die Ziffer Null, wie wir sie heute als Zahl verwenden?', ['Indien', 'Griechenland', 'Rom', 'Ägypten'], 'Indische Mathematiker wie Brahmagupta rechneten im 7. Jahrhundert mit der Null; über arabische Gelehrte kam sie nach Europa.', 'de:Null', ['Brahmagupta']),
  choice('log-wuerfel-gegenueber', 'logik', 2, 'Welche Augenzahl liegt bei einem üblichen Spielwürfel der Sechs gegenüber?', ['Eins', 'Zwei', 'Drei', 'Fünf'], 'Gegenüberliegende Seiten ergeben zusammen immer sieben.', 'de:Spielwürfel', ['sieben']),
  choice('log-unendlich-symbol', 'logik', 3, 'Wie sieht das mathematische Zeichen für „unendlich“ aus?', ['Eine liegende Acht', 'Ein Kreis mit Strich', 'Ein doppeltes Pluszeichen', 'Ein offenes Dreieck'], 'Das Symbol ∞ führte John Wallis 1655 ein.', 'de:Unendlichkeit', ['Wallis']),
  choice('log-quadratzahl', 'logik', 1, 'Was ist 12 mal 12?', ['144', '124', '132', '154'], 'Ein Dutzend Dutzend nennt man ein Gros.', 'en:Gross_(unit)', ['144']),
  choice('log-sudoku', 'logik', 2, 'Wie viele Kästchen hat ein klassisches Sudoku?', ['81', '64', '100', '72'], 'Neun Zeilen mal neun Spalten – unterteilt in neun 3×3-Blöcke.', 'de:Sudoku', ['81']),
  truefalse('log-tf-null-gerade', 'logik', 3, 'Wahr oder falsch: Die Zahl Null ist gerade.', true, 'Null ist durch zwei teilbar ohne Rest – also gerade.', 'en:Parity_of_zero', ['even']),
  open('log-open-pythagoras', 'logik', 3, 'Welcher Lehrsatz besagt a² + b² = c² im rechtwinkligen Dreieck?', 'Satz des Pythagoras', ['Pythagoras', 'Pythagoreischer Lehrsatz'], 'Der Satz war schon babylonischen Gelehrten lange vor Pythagoras bekannt.', 'de:Satz_des_Pythagoras', ['rechtwinklig']),
  estimate('log-est-sekunden-tag', 'logik', 3, 'Wie viele Sekunden hat ein Tag?', 86400, 's', [0, 1000000], '24 × 60 × 60 = 86.400 Sekunden.', 'de:Tag', ['86400']),
];
