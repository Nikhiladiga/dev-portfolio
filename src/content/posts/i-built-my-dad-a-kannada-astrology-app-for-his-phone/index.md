---
title: "I Built My Dad a Kannada Astrology App for His Phone"
description: "Dad wanted the charts he trusted on Windows, in Kannada, on his phone. I built an offline web app with Swiss Ephemeris and checked its results against JHora."
pubDate: 2026-12-06
topics: ["Personal", "Mobile", "Web"]
tags: ["Claude Code", "AI", "Astrology", "Progressive Web App"]
cover: "./image-01.png"
coverAlt: "Ananta Jyoti"
mediumUrl: "https://nikhiladigaz.medium.com/i-built-my-dad-a-kannada-astrology-app-for-his-phone-b938094ea74f"
---

My dad has used [Jagannatha Hora](https://www.vedicastrologer.org/jh/) (JHora) for years. If you’ve ever looked into Vedic astrology software, you’ve probably come across it. It’s a free Windows program by P.V.R. Narasimha Rao, it’s very thorough, and many astrologers treat it as the standard to check against 🏅

The trouble was that JHora runs on Windows and nothing else. My dad is more comfortable using his phone and he hates carrying the old Windows laptop. The app’s UI also feels a bit old and clunky now.

![JHora on Windows displays multiple charts, tables and a timeline side by side in one window.](./image-02.jpg)
_JHora (screenshot from vedicastrologer.org)_

What he wanted was simple to say. **JHora’s answers on his phone, in Kannada.**

So I built it. It’s called **ಅನಂತಜ್ಯೋತಿ (Ananta Jyoti)** 🕉️

## Features 📋

The whole interface is in Kannada, with planet, sign and nakshatra names the way Dad says them. It covers what he actually uses day to day.

-   **Birth charts (ಜಾತಕ).** The rashi chart, navamsha and dashamsha, the shadvarga table, planet positions to the second, and retrograde markers.
-   **Vimshottari dasha.** The maha dasha and bhukti periods, with dates, and which period is running now.
-   **Panchanga.** Tithi, nakshatra, yoga, karana and weekday for any moment.
-   **Prashna kundali (ಪ್ರಶ್ನ ಕುಂಡಲಿ).** A chart cast for the moment a question is asked, using the phone’s location.
-   **Taranukoola.** Shows which days are favourable for a person’s birth nakshatra, for choosing dates.
-   **PDF reports.** A printable chart report he can share.
-   **Saved people.** Family members’ birth details are saved on the phone, so their charts open in one tap.

![Ananta Jyoti shows Mahatma Gandhi’s birth details and a two-column grid of chart options in Kannada.](./image-03.png)

![The D-1 birth chart has tabs for D-9 and D-10 above it and a list of planetary positions below.](./image-04.png)
_Some screenshots from the app_

## The calculation engine 🪐

An astrology app is full of calculations based on the planet positions. I couldn’t write my own astronomy even if I wanted to, so I used the **Swiss Ephemeris** from Astrodienst. It’s the same library most serious astrology software uses, compiled to WebAssembly so it runs inside the browser. I use the Lahiri ayanamsa, which is what Dad uses.

The ephemeris data files are the bulkiest part. I kept only the range 1800 to 2399, about 1.8 MB, which covers every birth date we’ll ever need. The app caches them once, and after that nothing needs the network.

On top of that sit the classical calculations, including divisional charts by Parashara’s rules, nakshatras and padas, Vimshottari dasha, and the five parts of the panchanga.

## Technical decisions 🧑‍💻

I started off with a mobile app built using React Native, but I quickly ran into some issues. Since I did not want to get a developer account with either Google or Apple for this, installing an APK on each device and pushing updates was a pain. Moreover, family members with iOS devices could only use the app for 7 days since I used a Personal Team account to install the executable.

Also I’ve been burned by iOS App Store reviews before 🤕

A progressive web app (PWA) checked all the boxes:

-   **One app for every phone.** Android and iPhone both run it, and you can open it on a laptop too.
-   **No app store.** You open a link, tap “Add to Home Screen,” and it gets an icon like any other app.
-   **It works offline.** Once it’s installed, everything runs on the phone. Charts still work at a temple or in a village with no signal.
-   **Updates go out right away.** I deploy a fix, and the next time Dad opens the app he has it.

The app is built with Preact, Vite and TypeScript. Preact works like React but is only a few kilobytes, which keeps the app quick to load on Dad’s phone. All the heavy lifting happens in the Swiss Ephemeris WebAssembly module, so the rest of the app can stay small.

## Taranukoola, from a photo of a panchanga ⭐

Before every family event, the same question comes up. Is this day good for everyone involved? The answer partially depends on the tara, which is how the day’s nakshatra relates to each person’s birth nakshatra, and on whether that nakshatra suits the event at all.

The rules for this are printed as tables in our panchanga. I didn’t want to type them in by hand, so I took photos of the pages and gave them to Claude. It read the Kannada tables, and I turned them into data in the app.

-   **Good and bad taras.** Sampat, Kshema, Sadhaka, Mitra and Parama Mitra are good, and Vadha never is.
-   **Exceptions for some events.** Janma tara is fine for annaprashana, Vipat for upanayana, and Pratyara for travel and marriage.
-   **Muhurta nakshatras.** For 26 events, from naming ceremonies and upanayana to marriage and house warming, the table lists which nakshatras are best (ಉತ್ತಮ) and which are acceptable (ಮಧ್ಯಮ).

In the app, you add the birth nakshatras of two or more people, pick an event if there is one, and choose a date. The app works out the nakshatra at sunrise and shows whether the day is favourable for everyone.

![The Tarabala screen shows two selected birth stars and a red warning that the chosen date is unfavourable.](./image-05.png)

## Using JHora as the reference ✅

Dad trusts JHora, so I didn’t ask him to trust my app on its own. I checked it against JHora.

I also made him the app’s unofficial QA. He checked every detail himself and complained about every bug 😫

I wrote automated tests that calculate charts for well-known birth details, such as Swami Vivekananda’s, and compare every planet’s longitude with what JHora shows. They have to agree to within 0.1°. Every time I change the calculation code, the tests run again.

## Kannada, done properly 📚

Translating the labels was the easy part. The harder parts were these.

-   **Fonts.** Many phones show Kannada text poorly or not at all, so the app bundles its own Kannada fonts (Noto Sans Kannada and Baloo Tamma 2) and doesn’t depend on the phone’s.
-   **The names people actually use.** Full moon is ಹುಣ್ಣಿಮೆ, not the Sanskrit term, which Dad rarely uses. Tithis, nakshatras and karanas use the names you’d hear at home in Karnataka.
-   **Finding birth places.** A birth chart needs the exact latitude and longitude of the birthplace. The app searches a list of places from GeoNames, and the search forgives spelling. “Thirthahalli” and “Tirthahalli”, or “Puttur” and “Putur”, find the same town, because nobody spells Indian place names the same way twice.

## Private by design 🔒

Birth details are personal, so the app is built to keep them that way.

-   **Family-only access.** Before the app even opens, it asks for a Google sign-in, and only accounts on an approved list get in.
-   **Charts stay on the phone.** Saved birth details are stored in the phone’s browser and are never sent to a server.
-   **Location stays on the phone too.** The prashna chart uses the phone’s location for the calculation and sends it nowhere.

## The name 🙏

The home screen shows Sri Lakshmi Ananta Padmanabha of Perdur, and the app takes his name. ಅನಂತಜ್ಯೋತಿ means “Ananta’s light.” Since I stay in Perdur, this was a no-brainer.

## What Dad thinks 😊

My dad was absolutely delighted when I first installed the app (PWA) on his phone. He started entering the details of all family members and started looking at their horoscopes immediately!

Since then, he has asked me to add multiple new features to the application that are currently WIP.

Let’s just say I’ve never been this scared of a QA in my entire life 😅

## Thanks 🙌

To P.V.R. Narasimha Rao for JHora, which my dad has relied on for years and which this app is checked against. To Astrodienst for the Swiss Ephemeris. And to GeoNames for the place data. Ananta Jyoti is a family project and isn’t affiliated with or endorsed by any of them.
