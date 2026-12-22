# Sudoku – kontekst projektu dla Claude

Aplikacja PWA do grania w sudoku na telefonie: https://bardwal.github.io/Sudoku/
Właściciel: bardwal. Pierwsza użytkowniczka poza nim to jego mama – dostaje każdą aktualizację.
Rozmawiamy po polsku, interfejs aplikacji jest po polsku.

## Zasady, których pilnujemy zawsze

- **Bez spoilerów.** Aplikacja nigdy nie pokazuje rozwiązania ani jego fragmentów: żadnego „Rozwiąż”,
  „Podpowiedź”, „Sprawdź pole z rozwiązaniem”. Wolno sprawdzać konflikty (te same cyfry w wierszu,
  kolumnie, kwadracie) i liczbę rozwiązań łamigłówki. Narzędzia pomocnicze tylko **podświetlają**,
  nic nie wykreślają same (np. przyszłe „Sprawdź kolorowanie”). Claude też nie podaje rozwiązań w czacie.
- **Tylko Android, Chrome.** iPhone nie jest celem.
- **Czysty HTML/CSS/JS**, bez narzędzi do budowania i bez zależności z sieci (działa offline).
  Ten sam układ co https://github.com/bardwal/Habits.
- **Każda wersja**: podbić `VERSION` i dopisać wpis na początku `CHANGES` w `app.js`
  (to użytkownik widzi w okienku „Co nowego” – pisać prostym językiem, dla mamy), podbić `CACHE` w `sw.js`
  (inaczej telefony mogą trzymać starą wersję), zaktualizować plan w `README.md`.
- **Dane użytkowników są święte.** Zmiany formatu zapisu muszą wczytywać stare dane
  (`fixGame` w `app.js` naprawia i uzupełnia brakujące pola). Nie zmieniać klucza `localStorage`.
- Przed wypchnięciem przetestować w przeglądarce (Playwright jest w środowisku):
  `python3 -m http.server` i scenariusze: lista, nowa gra z kodu i linku, notatki, kolory, cofnij, kopia.
- Zmiany robimy na gałęzi i pokazujemy właścicielowi przed połączeniem z `main`
  (`main` = to, co dostaje mama).

## Architektura

| Plik | Co robi |
|---|---|
| `index.html` | widoki: `#v-list`, `#v-new`, `#v-game`, `#v-settings`, okno `<dialog id="dlg">` |
| `app.js` | cała logika |
| `style.css` | wygląd; zmienne kolorów z `light-dark()` dla jasnego i ciemnego motywu |
| `sw.js` | service worker: najpierw sieć, potem pamięć podręczna |
| `manifest.webmanifest`, `icons/` | instalacja; ikony PNG generowane z SVG przez `rsvg-convert` |
| `tools/grade.py` | generator i oceniacz łamigłówek (patrz niżej) |

**Nawigacja** przez hash: `''` lista, `#nowa`, `#ustawienia`, `#gra-<id>`.
Własne wpisy historii mają `history.state = {app:1}`, żeby systemowy przycisk Wstecz wracał do listy.
**Link do gry**: `#g=<81 znaków>&n=<nazwa>` – otwarcie dodaje grę (bez duplikatów po samej łamigłówce)
i podmienia adres na `#gra-<id>`.

**Zapis**: `localStorage['sudoku-pwa'] = { games: [...], seen: '<ostatnia obejrzana wersja>' }`.
Gra:
```
{ id, name, created, updated, done,
  given:  [81 liczb 0–9]   // cyfry łamigłówki
  user:   [81 liczb 0–9]   // cyfry wpisane przez gracza
  notes:  [81 tablic cyfr] // kandydaci (małe cyferki 3×3: 1 lewy górny … 9 prawy dolny)
  colors: { "pole-cyfra": "A1"|"A2"|"B1"|"B2" } }
```
- Kolor należy do pary (pole, kandydat). Pary przeciwieństw: A1 zielony / A2 niebieski,
  B1 pomarańczowy / B2 fioletowy. Kolor to pastelowe tło pod cyferką, cyferka pogrubiona.
- `prune()` usuwa kolor, gdy znika jego kandydat (zdjęcie notatki, wpisanie cyfry w pole,
  automatyczne wykreślenie z sąsiadów po wpisaniu cyfry).
- „Cofnij” = migawki `{given, user, notes, colors, done}` w pamięci (do 400), tylko w bieżącej sesji gry.
- Tryby klawiatury: `digit` / `notes` / `color` (wzajemnie wykluczające) + osobny `editMode`
  (poprawianie cyfr łamigłówki). W trybie kolorów cyfra spoza notatek jest ignorowana z komunikatem.
- Ekran gry to „czysta kartka”: bez podświetlania wiersza/kolumny, tylko wybrane pole i te same cyfry.

## Plan

### v0.2 – odczyt zdjęcia w telefonie (bez internetu, bez klucza API)
Zdjęcia będą rzadko (np. u mamy, łamigłówki z gazety). Główne źródło gier to linki/kody od Claude.
1. Wybór zdjęcia (`<input type=file accept=image/*>`; aparat Androida jest w wyborze).
2. Automatyczne wykrycie 4 rogów największej siatki 9×9 (na stronie gazety bywają inne łamigłówki
   obok) i pokazanie ich na zdjęciu – użytkownik może przeciągnąć rogi palcem.
3. Prostowanie perspektywy, podział na 81 pól.
4. Odróżnienie **druku** (czarny, gruby) od **ołówka** (szary, cienki, odręczny) – ołówkowe dopiski
   i kropki ignorować. Rozpoznanie drukowanych cyfr: mały model / wzorce wytrenowane na drukowanych
   fontach z augmentacją, wagi w pliku w repo, działanie w czystym JS (bez dużych bibliotek z sieci).
5. Ekran porównania: odczytana siatka obok zdjęcia, poprawki, potem walidacja (`checkPuzzle`) i „Graj”.
Przykład testowy: zdjęcie strony z różowym tłem, sudoku „Trudne”, z ołówkowymi dopiskami
(poprosić właściciela o zdjęcia testowe). Poprawny odczyt tego zdjęcia:
`700000052010023000060000800093000140000406000000210000009000030000087060480000009`.

### v0.3 – „Sprawdź kolorowanie” (tylko podświetla)
Dla aktywnej pary kolorów, na wszystkich pokolorowanych kandydatach (pod Multi-Coloring / 3D Medusa):
- **Color Wrap**: dwa kandydaty w tym samym kolorze, które się widzą (ta sama cyfra w polach
  z tego samego wiersza/kolumny/kwadratu albo dwie cyfry w jednym polu) → cały ten kolor jest fałszywy,
  obrysować na czerwono.
- **Color Trap**: niepokolorowany kandydat cyfry, który widzi oba kolory pary → przerywana obwódka.
- Podświetlenie znika przy następnym ruchu. Później: pułapki Medusy w jednym polu.

### Dalej
- Paczki gier według technik (np. „Trening: Simple Coloring”), ewentualnie wbudowane w aplikację.

## Generowanie nowych łamigłówek dla użytkownika

```
python3 tools/grade.py gen --need coloring --avoid x-wing,"naked 3","hidden 3" --count 3
python3 tools/grade.py grade <81 znaków>
```
Zawsze sprawdzić: dokładnie jedno rozwiązanie i techniki potrzebne do rozwiązania. Użytkownik podaje
poziom względem poprzednich gier i technikę, którą ćwiczy. Oddawać mu **link**
`https://bardwal.github.io/Sudoku/#g=<kod>&n=<nazwa>` (i ewentualnie siatkę tekstem), bez rozwiązania.
Dla porównania: „Trudne (z gazety)” rozwiązuje się parami i zablokowanymi kandydatami,
bez kolorowania; „Trening: Simple Coloring” wymaga Simple Coloring (wrap i trap).

## Historia
- Pierwsza wersja powstała jako artefakt na claude.ai („Sudoku ze zdjęcia”) z odczytem zdjęć przez Claude.
  Od v0.1 (22.12.2026) obowiązuje PWA; artefakt jest porzucony.
