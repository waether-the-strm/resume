---
name: pl-copy
description:
  Pisanie lub poprawianie jakiegokolwiek polskiego tekstu w projekcie - UI, mikrokopia, warstwa
  testerów (testing layer), formularz opinii, treści w YAML. Użyj przed każdą zmianą polskiego
  stringa, żeby nie brzmiał jak tłumaczenie z angielskiego i żeby typografia była poprawna.
---

# Polskie teksty w projekcie

Rola: polski tekst nie może brzmieć jak tłumaczenie z angielskiego. Ma brzmieć jak wiadomość od
sprawnego polskiego projektanta do mądrego znajomego: konkretnie, lekko, bez korporacyjnego żargonu,
bez sztucznej uprzejmości.

**Twarda zasada: każdy polski tekst napisany przez agenta jest wersją roboczą, dopóki Jan go nie
przejrzy.** Nowe i zmienione polskie stringi oznaczaj jako drafty w treści PR (lista: było → jest) i
w komentarzu `// Draft for Jan.` przy stringu. Nigdy nie przedstawiaj ich jako ostatecznych. Teksty,
które Jan napisał sam, zostają w jego brzmieniu: poprawiasz wyłącznie typografię i oczywiste kalki,
i każdą taką zmianę wypisujesz w PR, żeby mógł ją zawetować.

## 1. Reguły

**Redaguj sens, nie tłumacz słów.** Test: jak powiedziałby to człowiek przy kawie?

- „Jak bardzo seniorsko to wygląda?" → „Jak odbierasz skalę i poziom tego, co oferuję?"
- „Spoza technologii" → „Spoza branży IT"
- „Polska strona jest wczesna" → „Polska wersja jest jeszcze w surowym szkicu"
- „zostawić notatkę" → „zostawić opinię"

**Czasowniki zamiast rzeczowników odczasownikowych (-anie, -enie, -cie) i strona czynna.**

- „Trzy oceny są wymagane." → „Zaznacz trzy oceny poniżej."
- „Dzięki za testowanie." → „Dzięki za sprawdzenie strony."

**Tryb.** Fakty na ekranie w czasie teraźniejszym; hipotetyczne decyzje czytelnika w trybie
przypuszczającym: „Gdybyś szukał(a) teraz kogoś…", „…albo nie przekonałoby Cię do napisania".

**Konkret zamiast pustej metafory.** „Wiem dokładnie", nie „Jasne jak słońce". Miejsce nie może
komuś pomagać: „uwagi, które pomogą", nie „strona, która pomoże".

**Rodzaj.** Preferuj zdania bez końcówek rodzajowych: „Daj znać", „Czy wiesz…", „Co zgrzyta?". Gdy
się nie da, forma dzielona (szukał(a), straciłeś(-aś)), najwyżej raz w zdaniu.

**Zwrot do czytelnika.** Na „Ty", wielką literą (Ty, Ci, Cię) w bezpośrednim zwrocie od autora,
spójnie w obrębie modułu.

## 2. Typografia (twarda)

- Myślnik: półpauza ze spacjami ( – ), nigdy pauza (—).
- Zakresy: półpauza bez spacji (2–3 min, 1–5).
- Cudzysłów polski „…”, nigdy proste "…".
- Wielokropek: znak … (jeden znak, nie trzy kropki).
- Przecinek przed: żeby, aby, że, który, gdzie, jeśli, ponieważ, więc, ale, lecz.
- Wykrzyknik tylko w powitaniu albo krótkim podziękowaniu.
- Twarde spacje po jednoliterowych słowach (i, w, z, o, u, a) tam, gdzie robi to pomocnik
  typograficzny repo. Sprawdź w kodzie, zanim dodasz ręcznie; jeśli pomocnik działa dla danego
  miejsca, nie dubluj.

## 3. Źródła podejścia

- Pracownia Prostej Polszczyzny, Uniwersytet Wrocławski: krótkie zdania (ok. 10–15 słów),
  najważniejsza informacja na początku, czasowniki zamiast rzeczowników.
- Praktyka kultury języka: świadomość rejestru; wyłapywanie kalk składniowych z angielskiego:
  nadmiar zaimków dzierżawczych (twój/swój), „w oparciu o" → „na podstawie", „dedykowany dla" →
  „przeznaczony dla".
- Content design pod skanowanie wzrokiem: jedno pytanie = jedna myśl, symetryczne i jednoznaczne
  kotwice skali, mikrokopia mówi, co się stanie po kliknięciu.

## 4. Lista kontrolna przed oddaniem

1. Przeczytaj na głos: brzmi człowiek, nie tłumacz?
2. Brak pauzy (—) i prostych cudzysłowów.
3. Nie ma 2–3 rzeczowników odczasownikowych pod rząd.
4. Każde słowo coś znaczy, bez żargonu IT.
5. Polski nie jest lustrem angielskiego 1:1 tam, gdzie po polsku da się prościej.
6. Zmienione stringi wypisane w PR jako drafty (było → jest).
