# TODO

## Hosting

Kroki: [docs/hosting.md](docs/hosting.md).

- [ ] Włączyć w repo Private vulnerability reporting (Settings > Security)
- [ ] Założyć darmowy klaster M0 w MongoDB Atlas (silne hasło, 2FA)
- [ ] Podpiąć repo na Render i ustawić `MONGO_URI`
- [ ] Sprawdzić na Render, że limit logowań liczy się osobno dla każdego adresu IP (`CLIENT_IP_HEADER`)
- [ ] Po założeniu kont ustawić `DISABLE_REGISTRATION=true`

Przeniesienie danych na hosting: Settings > Backup and data > Export JSON, potem Import JSON na nowym adresie.

## Funkcje

- [ ] Zaległe zadania: lista niezrobionych z poprzednich dni i przeniesienie na dziś
- [ ] Zadania cykliczne: pominięcie lub zmiana jednego wystąpienia, data końca serii
- [ ] Powiadomienia o zadaniach i datach
- [ ] Polska wersja językowa
- [ ] Reset hasła i potwierdzanie adresu przez e-mail
- [ ] Instalacja na telefonie (PWA)
- [ ] Eksport do kalendarza (`.ics`)

## Kod

- [ ] Podzielić `public/app.js` na moduły (widoki, okna, API)
- [ ] Dodać do repo testy interfejsu w przeglądarce (Playwright)
- [ ] Import kopii w jednej transakcji, żeby błąd nie zostawiał części danych
