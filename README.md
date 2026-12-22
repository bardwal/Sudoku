# Sudoku

**Aplikacja: https://bardwal.github.io/Sudoku/** (wielkość liter ma znaczenie)

Sudoku do grania na telefonie (Android). Bez podpowiedzi i bez pokazywania rozwiązania – rozwiązujesz sam.

- **Lista gier**: wiele gier naraz, miniatury, postęp, osobno ukończone.
- **Nowa gra**: z linku, z kodu (81 znaków, `0` lub `.` to puste pole) albo wpisana ręcznie.
  Aplikacja sprawdza, czy łamigłówka ma dokładnie jedno rozwiązanie (nie pokazując go).
- **Notatki**: małe cyferki w układzie 3×3 (1 w lewym górnym rogu, 9 w prawym dolnym).
  Po wpisaniu cyfry znika ona z notatek w wierszu, kolumnie i kwadracie.
- **Kolory**: kolorowanie kandydatów do Simple Coloring – dwie pary przeciwnych kolorów
  (zielony/niebieski, pomarańczowy/fioletowy), zamiana kolorów w parze, czyszczenie.
- **Cofnij** obejmuje wszystko: cyfry, notatki i kolory.
- **Wyślij link**: gra jako link, np. na WhatsAppie. Otwarcie linku dodaje grę do listy.
- **Kopia zapasowa**: eksport/import pliku JSON.

Wszystkie dane zostają w telefonie (pamięć przeglądarki). Nic nie jest wysyłane na serwer.

## Link do gry

```
https://bardwal.github.io/Sudoku/#g=<81 cyfr>&n=<nazwa>
```

## Instalacja na telefonie

1. Otwórz https://bardwal.github.io/Sudoku/ w Chrome na Androidzie.
2. Menu ⋮ → **Zainstaluj aplikację** / **Dodaj do ekranu głównego**.

Nowe wersje instalują się same przy następnym otwarciu z internetem.

## Technicznie

Czysty HTML/CSS/JavaScript, bez narzędzi do budowania. PWA (manifest + service worker – działa offline).

| Plik | Co robi |
|---|---|
| `index.html` | szkielet strony i widoki |
| `app.js` | cała logika: gry, plansza, notatki, kolory, kopia |
| `style.css` | wygląd |
| `sw.js` | tryb offline i aktualizacje |
| `manifest.webmanifest`, `icons/` | instalacja jako aplikacja |
| `tools/grade.py` | generator i oceniacz łamigłówek (nie jest częścią aplikacji) |
| `CLAUDE.md` | kontekst i zasady projektu dla Claude Code |

Przy każdej wersji: podbić `VERSION` i dopisać `CHANGES` w `app.js` (to widzi użytkownik w „Co nowego”)
oraz `CACHE` w `sw.js`.

Uruchomienie lokalnie: `python3 -m http.server` w tym folderze i otwórz http://localhost:8000.

## Plan

- [x] v0.1 – lista gier, gry z linku/kodu/ręcznie, notatki, kolory, wysyłanie linku, kopia zapasowa
- [ ] v0.2 – odczyt zdjęcia w telefonie (wykrycie siatki, poprawianie rogów, rozpoznanie drukowanych cyfr)
- [ ] v0.3 – „Sprawdź kolorowanie”: podświetlanie Color Wrap i Color Trap
- [ ] paczki gier według technik
