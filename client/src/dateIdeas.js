// Date-Ideen für das Roulette: kreativ, aber ohne großen Aufwand umsetzbar.
// t = kurzer Name fürs Rad (max. ~15 Zeichen), d = Idee, prep = Dresscode & Gepäck, from = Vorschlag Uhrzeit
export const DATE_IDEAS = [
  { t: 'Wohnzimmer-Picknick', d: 'Decke auf den Boden, Kerzen an, Fingerfood und eure Lieblingsplaylist. Handy-Verbot inklusive.', prep: 'Gemütliche Sachen, Hunger', from: '19:00' },
  { t: 'Sunset-Spaziergang', d: 'Zum schönsten Aussichtspunkt in der Nähe laufen, Thermoskanne mit Tee oder Glühwein dabei.', prep: 'Warme Jacke, bequeme Schuhe', from: '' },
  { t: 'Kochduell', d: 'Jeder kocht einen Gang mit drei Zutaten, die der andere heimlich aussucht. Die Jury seid ihr beide.', prep: 'Schürze, Mut', from: '18:30' },
  { t: 'Fotosafari', d: 'Zehn Motive auf einer Liste (z. B. „etwas Rundes“, „ein Hund mit Hut“). Wer findet mehr in einer Stunde?', prep: 'Handy geladen, bequeme Schuhe', from: '14:00' },
  { t: '10-€-Flohmarkt', d: 'Jeder hat 10 € und 30 Minuten, um das schrägste Geschenk für den anderen zu finden.', prep: 'Bargeld, Stofftasche', from: '10:00' },
  { t: 'Karaoke zuhause', d: 'YouTube-Karaoke, Haarbürste als Mikro, Punktetafel am Kühlschrank.', prep: 'Glitzer erlaubt', from: '20:00' },
  { t: 'Sterne gucken', d: 'Raus aus der Stadt, Decke ins Gras oder auf die Motorhaube, Sternbilder-App an.', prep: 'Decke, warme Socken, Snacks', from: '21:00' },
  { t: 'Museums-Duell', d: 'Ausstellung besuchen, jeder wählt heimlich sein Lieblingsstück und erklärt es danach beim Kaffee.', prep: 'Bequeme Schuhe', from: '15:00' },
  { t: 'Spieleabend', d: 'Brett- oder Kartenspiel mit Wetteinsatz: Wer verliert, schuldet eine Massage.', prep: 'Siegeswille', from: '19:30' },
  { t: 'Frühstücksdate', d: 'Am Wochenende in ein Café, das ihr noch nicht kennt. Jeder bestellt für den anderen.', prep: 'Ausgeschlafen sein', from: '10:00' },
  { t: 'Zusammen malen', d: 'Eine Leinwand, abwechselnd je 5 Minuten malen, ohne zu reden. Das Ergebnis wird aufgehängt.', prep: 'Alte Klamotten', from: '17:00' },
  { t: 'Heimkino', d: 'Jeder bringt einen Film mit, Münzwurf entscheidet. Snackbar mit Popcorn und Lieblingssüßem.', prep: 'Jogginghose, Kuscheldecke', from: '20:00' },
  { t: 'Tourist spielen', d: 'Einen Tag Touristen in der eigenen Stadt: Sehenswürdigkeit, Postkarte schreiben, typisches Essen.', prep: 'Sonnenbrille, Kamera', from: '11:00' },
  { t: 'Raclette-Abend', d: 'Raclette oder Fondue, jeder bringt zwei Überraschungszutaten mit.', prep: 'Hunger, zwei Zutaten', from: '19:00' },
  { t: 'Neue Sportart', d: 'Bouldern, Minigolf, Bowling oder Tischtennis – etwas, das keiner von euch richtig kann.', prep: 'Sportsachen', from: '16:00' },
  { t: 'Zeitkapsel', d: 'Briefe an euch in einem Jahr schreiben, dazu ein paar Fotos. Erst am Jahrestag öffnen.', prep: 'Stift, ein Lieblingsfoto', from: '19:00' },
  { t: 'Radtour ins Blaue', d: 'An jeder Kreuzung entscheidet eine Münze. Ziel: das erste Café, an dem ihr vorbeikommt.', prep: 'Fahrrad, Regenjacke, Münze', from: '13:00' },
  { t: 'Throwback-Abend', d: 'Alte Fotos durchschauen, eure Songs von damals hören, das erste Date nachspielen.', prep: 'Fotos raussuchen', from: '20:00' },
  { t: 'Cocktailkurs', d: 'Drei Cocktails (oder Mocktails) nach YouTube-Tutorial mixen und benoten.', prep: 'Zutaten, Shaker oder Marmeladenglas', from: '20:00' },
  { t: 'Buch-Tausch', d: 'In der Buchhandlung sucht jeder ein Buch für den anderen aus, danach Kaffee und Begründung.', prep: 'Neugier', from: '15:00' },
  { t: 'Wellness-Abend', d: 'Gesichtsmasken, Fußbad, Tee und abwechselnd Massage. Ruhige Musik an, Handys aus.', prep: 'Bademantel, Lieblingsöl', from: '19:30' },
  { t: 'Pizza von Null', d: 'Teig selbst kneten, jeder belegt eine Hälfte für den anderen.', prep: 'Schürze', from: '18:00' },
  { t: 'Wie gut kennst du', d: 'Jeder schreibt 15 Fragen über sich. Für jede richtige Antwort gibt es ein Stück Schokolade.', prep: 'Zettel, Schokolade', from: '20:00' },
  { t: 'Nachtwanderung', d: 'Nach Einbruch der Dunkelheit eine bekannte Strecke laufen, nur mit Taschenlampe.', prep: 'Taschenlampe, festes Schuhwerk', from: '21:00' },
  { t: 'Tanzstunde', d: 'Ein Tanz-Tutorial im Wohnzimmer: Salsa, Walzer oder Discofox. Am Ende einmal ohne Video.', prep: 'Schuhe mit glatter Sohle', from: '19:00' },
  { t: 'Fremde Küche', d: 'Restaurant mit einer Küche, die ihr beide noch nie probiert habt. Bestellt das, was ihr nicht aussprechen könnt.', prep: 'Abenteuerlust', from: '19:00' },
  { t: 'Seetag', d: 'Zum nächsten See oder Fluss, Steine flitschen, Picknick mitnehmen.', prep: 'Handtuch, Picknickkorb', from: '12:00' },
  { t: 'Bastelabend', d: 'Origami, Lichterketten-Glas oder Fotocollage – ein kleines Projekt, das bleibt.', prep: 'Schere, Kleber', from: '18:30' },
  { t: 'Blindverkostung', d: 'Drei Weine, Säfte oder Schokoladen blind probieren und raten. Wer liegt öfter richtig?', prep: 'Augenbinde, Probierstücke', from: '20:00' },
  { t: 'Spielecafé', d: 'In ein Brettspiel-Café gehen und ein Spiel ausprobieren, das ihr nicht kennt.', prep: 'Gute Laune', from: '17:00' },
  { t: 'Sonnenaufgang', d: 'Früh raus, Frühstück einpacken und den Sonnenaufgang von einem Hügel aus anschauen.', prep: 'Wecker, Kaffee im Becher, Decke', from: '06:30' },
  { t: 'Bucket List', d: 'Bei einem Drink eure gemeinsame Bucket List schreiben – und das erste Ding direkt terminieren.', prep: 'Stift und Papier', from: '20:00' },
  { t: 'Mini-Roadtrip', d: 'Eine Stunde in irgendeine Richtung fahren, in den ersten Ort mit Eisdiele oder Bäcker.', prep: 'Playlist, Snacks', from: '11:00' },
  { t: 'Dinner in Schwarz', d: 'Abendessen bei Kerzenlicht mit Dresscode: beide in Schwarz, Tisch so schick wie möglich.', prep: 'Schwarzes Outfit', from: '19:30' },
  { t: 'Kinderspiele', d: 'Spielplatz bei Nacht, Seifenblasen, Kreide auf dem Gehweg – einmal wieder albern sein.', prep: 'Seifenblasen, Kreide', from: '18:00' },
  { t: 'Podcast-Spaziergang', d: 'Gemeinsam eine Folge hören (ein Kopfhörer je Ohr) und danach im Café darüber diskutieren.', prep: 'Kopfhörer, bequeme Schuhe', from: '15:00' },
];

export function pickIdeas(n = 10) {
  const a = [...DATE_IDEAS];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
