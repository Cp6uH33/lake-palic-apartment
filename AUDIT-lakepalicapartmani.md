# Audit sajta lakepalicapartmani.rs — zadaci za Claude Code

> **Za Claude Code:** Ovo je audit produkcionog sajta https://lakepalicapartmani.rs (React + Vite + Tailwind + Swiper, hostovan na Netlify, forme preko Netlify Forms). Prođi kroz zadatke **redom po prioritetu** (P0 → P3). Za svaki zadatak: pronađi relevantni kod u repou, uradi izmenu, i proveri je prema „Kriterijumu prihvatanja". Ne menjaj vizuelni dizajn (boje, raspored, tipografiju) osim tamo gde zadatak to izričito traži. Posle svake grupe zadataka pokreni `npm run build` i proveri da build prolazi. Na kraju napiši kratak izveštaj šta je urađeno, a šta nije i zašto.

Datum audita: 26. 11. 2026. Mereno u Chrome-u (desktop 1536px i mobilni prikaz 390px), analizom DOM-a, mrežnih zahteva, HTTP zaglavlja i JS bundle-a.

---

## Sažetak

| Oblast | Stanje |
|---|---|
| Ukupna težina slika na stranici | **~7,5 MB** (53 slike) — od toga **~5,6 MB samo 8 slika Apartmana Petkov** |
| JS bundle | 1 fajl, **348 KB** (bez code-splittinga) |
| Početni HTML | ~5 KB, **prazan `<body>`** — sav sadržaj se crta tek posle JS-a (CSR) |
| Keširanje | `max-age=0` čak i za heširane `/assets/*` fajlove i sve slike |
| Kontakt forma | Radi (upiti stižu u Netlify), ali pri grešci korisnik ipak vidi „uspešno" |
| Cookie banner (CookieYes) | **Ne radi** — greška u konzoli, GA se učitava bez pristanka |
| Mobilna navigacija | **Ne postoji** — na telefonu se vide samo zastavice jezika |
| CLS (pomeranje layouta) | 0.000 — odlično |
| HTTPS / HSTS | OK |

---

## P0 — Kritično (može da košta rezervacija ili je pravni problem)

### P0-1. Kontakt forma: popraviti lažni „uspeh" (forma inače radi)
**Status:** Vlasnik je proverio — Netlify detektuje formu `rezervacija` i upiti stižu. **Ne menjati način na koji je forma trenutno definisana/detektovana** (ne dirati skrivenu formu i atribute `data-netlify`, `netlify-honeypot`, `form-name`), da se detekcija ne pokvari.

**Problem:**
1. Submit handler ne proverava status odgovora:
   ```js
   fetch("/", { method: "POST", ... }).then(() => r("success")).catch(() => r("error"))
   ```
   `fetch` ne baca grešku na 404/500, pa korisnik vidi „uspešno poslato" i kad upit nije primljen.

**Rešenje:**
- Ako se dodaju nova polja (P2-2: datumi, broj gostiju, apartman), dodati ih **i u skrivenu formu** koju Netlify koristi za detekciju, sa istim `name` atributima — inače Netlify neće sačuvati nova polja.
- U submit handleru:
  ```js
  const res = await fetch("/", {...});
  if (!res.ok) throw new Error(res.status);
  ```
  i prikazati grešku sa alternativom (telefon / WhatsApp) ako ne uspe.

**Kriterijum prihvatanja:** forma `rezervacija` i dalje postoji u Netlify → Forms; test submit se pojavljuje u listi; simulirani 404 prikazuje poruku o grešci, ne „uspeh".

### P0-2. Cookie banner je pokvaren, Google Analytics radi bez pristanka
**Problem:** CookieYes skripta baca grešku: *„Looks like your website URL has changed… update the registered URL on your CookieYes account"* — sajt je registrovan na staroj netlify.app adresi. Banner se ne prikazuje, a `gtag` šalje podatke odmah pri učitavanju. To je prekršaj GDPR/ZZPL i dodatna JS greška na svakoj poseti.

**Rešenje:**
- (Ručno, vlasnik) U CookieYes nalogu promeniti registrovani domen na `lakepalicapartmani.rs`.
- (Kod) Uvesti **Google Consent Mode v2**: pre `gtag('config', ...)` postaviti
  ```js
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', wait_for_update: 500 });
  ```
  i ažurirati na `granted` tek kad korisnik prihvati (CookieYes ima ugrađenu podršku za Consent Mode — uključiti je).
- Alternativa ako CookieYes nije potreban: zameniti ga lakim sopstvenim bannerom (nekoliko KB) koji upravlja consent-om.

**Kriterijum prihvatanja:** nema grešaka u konzoli; pri prvoj poseti vidi se banner; pre klika „Prihvati" nema zahteva ka `google-analytics.com/g/collect` sa punim kolačićima.

### P0-3. Slike Apartmana Petkov su ogromne (5,6 MB)
**Problem:** `petkov1.webp` … `petkov8.webp` su **4000×3000 px, 572–900 KB svaka**, a prikazuju se u kartici od ~377×320 px. Jedna kartica je teža od celog ostatka sajta. Na mobilnom podatku ovo je glavni razlog sporosti i potrošnje.
Takođe: `PSlika6.webp` je 2048×1536 (126 KB) dok su ostale slike u toj galeriji 800×600.

**Rešenje:**
- Napraviti skriptu (npr. `scripts/optimize-images.mjs` sa `sharp`) koja za svaku sliku galerije generiše varijante **480w, 800w, 1200w** u WebP (quality ~75) i AVIF.
- U komponenti za slajder koristiti `srcset` + `sizes`:
  ```html
  <img src="/img/petkov1-800.webp"
       srcset="/img/petkov1-480.webp 480w, /img/petkov1-800.webp 800w, /img/petkov1-1200.webp 1200w"
       sizes="(max-width: 640px) 100vw, 400px"
       width="800" height="600" loading="lazy" decoding="async" alt="…">
  ```
- Originale od 4000 px izbaciti iz `public/`.

**Kriterijum prihvatanja:** nijedna slika galerije nije veća od ~120 KB; ukupna težina slika pri punom skrolu < 2 MB.

---

## P1 — Visok prioritet (brzina, mobilni UX, SEO)

### P1-1. Nema mobilne navigacije
**Problem:** Na ekranu 390 px header prikazuje samo tri zastavice jezika. Linkovi „Apartmani" i „Kontakt" postoje samo na desktopu. Stranica na mobilnom ima **~11 500 px visine**, a korisnik nema način da skoči na apartmane, cene ili formu.

**Rešenje:** Dodati hamburger meni (ili kompaktni sticky bar) za `< md` sa linkovima: Apartmani (`#smestaj`), Okolina, Pitanja, Upit (`#rezervacija`), Kontakt (`#kontakt`). Dugme mora imati `aria-label`, `aria-expanded`, zatvaranje na Esc i na klik linka. Uz to, na mobilnom razmotriti stalno vidljivo CTA dugme „Pošalji upit" / „Pozovi".

**Kriterijum prihvatanja:** na 360–414 px širini sve sekcije su dostupne iz menija u ≤ 2 tapa.

### P1-2. Fiksni header prekriva naslove sekcija pri skoku na sidro
**Problem:** Na mobilnom, posle skoka na `#smestaj`, naslov „Apartmani" je zaklonjen tamnom trakom headera.
**Rešenje:** U globalnom CSS-u dodati `html { scroll-behavior: smooth; }` i na sekcije sa `id` `scroll-margin-top: <visina headera>` (Tailwind: `scroll-mt-20` ili sl.).

### P1-3. Hero slika je premala za desktop, a ista za sve ekrane
**Problem:** `hero.webp` je **800×600** (11 KB — jako kompresovana), a na desktopu se razvlači na ~1520×711 → mutna. `width/height` atributi kažu 1920×1080, što ne odgovara stvarnom fajlu. Hero je i LCP element.
**Rešenje:** Generisati hero u 640w / 1080w / 1600w / 1920w (WebP + AVIF, kvalitet ~70), koristiti `<picture>` sa `srcset/sizes`, ispraviti `width`/`height` na stvarne proporcije, zadržati `fetchpriority="high"` i `loading="eager"`. U `<head>` `preload` prebaciti na `imagesrcset` + `imagesizes` da browser preuzme pravu varijantu.

### P1-4. Hero `min-h-[100vh]` na mobilnom
**Problem:** Na iOS/Android `100vh` uključuje prostor iza adresne trake → hero „seče" CTA dugme i recenziju, a skok sadržaja kad se traka sakrije.
**Rešenje:** `min-h-[100svh]` (sa fallbackom `min-h-screen` za stare browsere): `class="min-h-screen min-h-[100svh]"`.

### P1-5. Keširanje: sve se ponovo proverava na svakoj poseti
**Problem:** Svi fajlovi, uključujući heširane `assets/index-*.js|css`, imaju `Cache-Control: public, max-age=0, must-revalidate` (Netlify default). Svaka nova poseta ponovo validira 50+ fajlova.
**Rešenje:** U `netlify.toml`:
```toml
[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/*.webp"
  [headers.values]
    Cache-Control = "public, max-age=604800, stale-while-revalidate=86400"
```
(Bolje dugoročno: slike prebaciti u `src/assets` i importovati ih, pa Vite doda heš u ime i mogu dobiti `immutable`.)

### P1-6. Prazan HTML — sav sadržaj zavisi od JavaScripta (CSR)
**Problem:** Server vraća `<body>` bez ikakvog sadržaja; H1, tekstovi, apartmani i forma se pojavljuju tek kad se preuzme i izvrši 348 KB JS-a. Na sporom mobilnom (3G/4G, slabiji telefon) to znači belu/tamnu stranicu nekoliko sekundi, a i Google/Booking/Facebook botovi koji ne izvršavaju JS vide prazan sajt.
**Rešenje (izabrati jedno):**
- **Preporučeno:** prerender u build vremenu — npr. `vite-plugin-prerender` / `vite-react-ssg`, ili migracija na Astro (sajt je u suštini statičan). Rezultat: `dist/index.html` sadrži kompletan HTML, React se samo „hidrira".
- Minimum: u `index.html` ručno ubaciti statički hero (H1, podnaslov, CTA, hero sliku) koji React zameni pri mountu.

**Kriterijum prihvatanja:** `curl https://lakepalicapartmani.rs | grep "<h1"` vraća naslov.

### P1-7. Prevelik i nepodeljen JS bundle (348 KB)
**Problem:** Jedan fajl sadrži React, Swiper, sve prevode i sve sekcije.
**Rešenje:**
- `React.lazy` + `Suspense` za sekcije ispod prvog ekrana (Okolina, FAQ, Forma, Mapa, Footer).
- Uvoziti samo potrebne Swiper module (`swiper/modules` → npr. samo `Navigation`, `Pagination`) i samo njihov CSS.
- Pokrenuti `npx vite-bundle-visualizer` i ukloniti nekorišćene zavisnosti.
**Cilj:** početni JS < 150 KB (nekompresovano).

### P1-8. Google Fonts: blokira renderovanje i učitava nepotrebne varijante
**Problem:** Stylesheet sa `fonts.googleapis.com` je render-blocking (dodatni DNS + konekcija ka 2 domena pre prvog prikaza). Učitava se Playfair Display u **5 varijanti** (400, 600, 700, 800, 400 italic), a koristi se samo **700**; Inter u 4 težine (300–600).
**Rešenje:** Self-hostovati fontove (npm `@fontsource-variable/inter` i `@fontsource/playfair-display/700.css`, samo `latin` + `latin-ext` subset zbog č, ć, š, ž, đ), `font-display: swap`, i `preload` samo za Playfair 700 i Inter 400. Ukloniti `preconnect` i link ka Google Fonts.

### P1-9. Jezici (EN / HU) nisu vidljivi pretraživačima i ne pamte se
**Problem:** Promena jezika menja samo tekst na stranici: URL ostaje `/`, `<html lang>` ostaje `sr`, `<title>` i `meta description` ostaju na srpskom, izbor se ne pamti (posle osvežavanja se vraća srpski). Google indeksira samo srpsku verziju, pa strani gosti ne nalaze sajt na engleskom/mađarskom.
**Rešenje:**
- Rute po jeziku: `/` (sr), `/en/`, `/hu/` — svaka prerenderovana (videti P1-6).
- Po jeziku menjati `lang`, `title`, `description`, `og:*`.
- U `<head>` svake verzije `hreflang` linkovi (`sr`, `en`, `hu`, `x-default`) i sopstveni `canonical`.
- Sitemap sa sve tri verzije.
- Zapamtiti izbor u `localStorage` (u `try/catch`).

---

## P2 — Srednji prioritet

### P2-1. Pristupačnost i touch targeti
- Dugmad za jezik su 32–35 px, Viber/WhatsApp 36 px → minimum **44×44 px** (može ostati isti vizuelni krug uz veći klikabilni padding).
- Tri interaktivna elementa **bez pristupačnog imena**: plutajuće dugme dole desno (`fixed bottom-6 right-6`), dugme `w-14 h-14` u kontakt delu, i ikonica-link u footeru. Dodati `aria-label`.
- Link u footeru ima `href="#"` → ili pravi URL (Instagram/Facebook?) ili `<button>` ako je „nazad na vrh".
- Nema `prefers-reduced-motion`: animacije `logo-marquee` (beskonačna), `bounceIn` (2,5 s) i Swiper autoplay treba isključiti za korisnike koji to traže:
  ```css
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }
  ```
- Tekst 12 px na mobilnom (autori recenzija, „Prizemlje / Prvi sprat", tagovi) → podići na min. 13–14 px ili proveriti kontrast.

### P2-2. Forma — UX za upit o smeštaju
- Dosadašnji upiti pokazuju da gosti datume i broj osoba ručno pišu u poruku. Nema polja koja su ključna za ponudu: **datum dolaska, datum odlaska, broj gostiju, izbor apartmana**. Bez njih skoro svaki upit traži dodatnu prepisku. Dodati ih (`type="date"`, `min` = danas; odlazak > dolazak; `select` za apartman) — i u statičku Netlify kopiju forme (P0-1).
- Dodati `autocomplete` atribute: `given-name`, `family-name`, `email`, `tel`.
- `inputmode="tel"` na telefonu; vizuelno označiti obavezna polja (*).
- Dugme tokom slanja onemogućiti (sprečava duple upite).

### P2-3. Logotipi u headeru imaju pogrešne dimenzije i renderuju se 3×
- Svih 5 logotipa ima `width="80" height="80"` iako su pravougaoni (npr. 321×230, 371×171) → staviti stvarne proporcije.
- Za marquee se ista lista renderuje tri puta (15 `<img>` umesto 5). Duplikate označiti `aria-hidden="true"` i `alt=""` da čitači ekrana ne čitaju svaki logo tri puta.

### P2-4. Google Maps iframe
Mapa se učitava kao pun Google Maps embed (~0,5–1 MB JS-a). Zameniti „fasadom": statična slika mape (ili stilizovan blok sa adresom) + dugme „Otvori mapu" koje tek na klik ubacuje iframe ili otvara `https://maps.google.com/?q=...`.

### P2-5. Strukturirani podaci (JSON-LD) ne odgovaraju sadržaju
- `FAQPage` šema sadrži pitanja („Gde se nalaze apartmani…", „Koliko košta smeštaj…") koja **nisu** među vidljivim pitanjima na stranici (vidljiva su: plaćanje, otkazivanje, check-in, parking, Wi-Fi/klima, posteljina). Google zahteva da šema odgovara vidljivom sadržaju → generisati JSON-LD iz istog niza podataka iz kog se renderuje FAQ.
- `LodgingBusiness`: dopuniti `geo` (lat/lng), `priceRange`, `checkinTime`, `checkoutTime`, `amenityFeature`, `numberOfRooms`, i ako postoji — `aggregateRating` samo sa stvarnim recenzijama.
- Ujednačiti naziv: `title` kaže „Lake Palić Apartment", `og:title` i JSON-LD „Lake Palić Apartments".

### P2-6. SEO osnove
- H1 je samo „Jezero Palić" → npr. „Apartmani na Paliću – 2 minuta od jezera" (zadržati vizuelni stil, menja se samo tekst).
- `sitemap.xml` ima samo 1 URL — proširiti kad se uvedu jezičke rute.
- **Soft 404:** svaka nepostojeća adresa (npr. `/nepostoji`) vraća 200 i početnu stranu. Dodati `public/404.html` i u `_redirects`/`netlify.toml` ukloniti catch-all `/* /index.html 200` (sajt je jedna strana, nije potreban) ili ga ograničiti.
- `favicon.ico` vraća HTML (zbog catch-all pravila) — dodati pravi `favicon.ico`, `apple-touch-icon.png` (180×180), `site.webmanifest` i `<meta name="theme-color" content="#0E3F40">`.
- `og:image` je hero od 800×600 → napraviti namensku 1200×630 sliku, dodati `og:image:width/height`, `og:locale` (`sr_RS`), `twitter:card=summary_large_image`.
- `meta keywords` se ne koristi — može se ukloniti.

### P2-7. Sigurnosna HTTP zaglavlja
Nedostaju `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`/`frame-ancestors`, `Permissions-Policy`. Dodati u `netlify.toml`:
```toml
[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    X-Frame-Options = "SAMEORIGIN"
    Permissions-Policy = "camera=(), microphone=(), geolocation=()"
```
(CSP dodati tek posle testiranja, zbog GA, CookieYes i Google Maps.)

---

## P3 — Nisko / sitnice

- **Viber link** `viber://chat?...` na desktopu bez instaliranog Vibera ne radi ništa — na desktopu prikazati broj ili koristiti `viber://chat?number=%2B381...` uz fallback tekst.
- **Nedosledan tekst:** u sekciji Apartmani piše „dva minuta hoda od jezera", a u FAQ šemi „nekoliko minuta". Ujednačiti svuda na jednu tačnu tvrdnju.
- Slajderi: dodati `decoding="async"` na sve slike galerije; Swiper `lazyPreloadPrevNext: 1` da se ne preuzimaju slajdovi daleko unapred.
- `bounceIn` animacija podnaslova traje 2,5 s — skratiti na ≤ 0,8 s.
- `<noscript>` poruka postoji — dobro, ali nakon P1-6 sadržaj će biti vidljiv i bez JS-a.
- Proveriti da `www.lakepalicapartmani.rs` i `http://` rade 301 redirect na `https://lakepalicapartmani.rs/` (nije mereno).

---

## Šta je dobro (ne dirati)
- CLS 0.000 — slike galerije imaju `width/height`, nema skakanja layouta.
- Hero ima `preload` + `fetchpriority="high"`, galerije imaju `loading="lazy"`.
- HTTPS + HSTS, HTTP/2, Brotli kompresija.
- `lang="sr"`, `canonical`, `meta description`, alt tekstovi na svim slikama.
- Inputi forme imaju 16 px font (iOS ne zumira pri fokusu), honeypot protiv spama.

---

## Redosled rada (predlog za Claude Code)
1. P0-1 forma → P0-3 slike → P1-5 keš (brzi dobici, mali rizik). Fajl `public/og-image.jpg` (1200×630, bez natpisa) je već pripremljen — za P2-6 samo podesiti meta tagove da pokazuju na njega.
2. P1-1/P1-2 mobilni meni i sidra → P1-3/P1-4 hero
3. P1-8 fontovi → P1-7 code-splitting
4. P1-6 prerender → P1-9 jezičke rute (najveća izmena — raditi u posebnoj grani)
5. P2 pa P3
6. Na kraju: Lighthouse (mobile) pre/posle i upisati rezultate na dno ovog fajla.

> **P0-2 (CookieYes)** zahteva i ručni korak u CookieYes nalogu — Claude Code može pripremiti kod za Consent Mode, ali promenu domena mora uraditi vlasnik.
