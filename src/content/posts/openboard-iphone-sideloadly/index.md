---
title: "I Ported an Open-Source Mac App to My iPhone Without the App Store"
description: "I’d never worked with Rust or UniFFI. Here’s how my experience with Swift helped me bring OpenBoard to my iPhone and install it with Sideloadly."
tags: ["iOS","Rust","SwiftUI","SQLite","Sideloadly"]
topics: ["Mobile","Personal"]
cover: "./openboard-iphone.jpg"
coverAlt: "OpenBoard on iPhone showing Home, a board lane and a work item with Markdown notes."
draft: false
pubDate: "2027-01-02"
---

In 2026, after getting an AI subscription, I started working on many things in parallel. At one point, I finally decided to use a planner for all my tasks and projects. I started using [Linear](https://linear.app/) and I really liked the UI, but the issue limit on the free plan was not something that I could live with.

So I started looking for an alternative. I wanted something simpler and lighter with a great UI.

That’s when YouTube recommended [Igor Syrbu’s launch video](https://www.youtube.com/watch?v=TgPPFoDO5I4) for an app called [OpenBoard](https://github.com/igorsyrbu/openboard).
I immediately fell in love with how simple and intuitive the UI was. I started using OpenBoard every day on my Mac, and now all my tasks live there.

There was just one problem. **OpenBoard didn’t have an iOS app.**

I get a lot of ideas when I’m away from my desk. Most of them end up in the Notes app on my phone and never see the light of day 🤦🏾‍♂️

All I wanted to do was type the idea directly into OpenBoard on my phone and tap **Add**. So like every engineer with an AI subscription and time to kill, I [forked OpenBoard](https://github.com/Nikhiladiga/openboard#iphone) and built an iOS app. 📱


I mostly work with JS but can work my way around Python, Golang and other high-level languages comfortably. One thing that stopped me in my tracks while porting OpenBoard to iOS was that the core parts of it were built using Rust. 

## How much Rust do I know? 🦀

Absolutely none. 😅

But since I knew the basics of Swift and had worked with the Objective-C bindings before, I thought of applying the same idea to this port. I read about UniFFI and related to it since I had also written JNI bindings for Android apps before. The goal was the same. Make native code callable from another language.  

If you're coming from the world of JavaScript, you can think about UniFFI like calling C++ bindings from Node.js.

That gave me a starting point. If the Mac app was already calling Rust from Swift, I could do the same thing on my iPhone.

Take that **Add** button I wanted. Here’s [the line of Swift](https://github.com/Nikhiladiga/openboard/blob/c51f4b9bf1d5175c763781ab203aef6b91520a78/ios/Sources/TaskScreens.swift#L367) that creates a task when I tap it.

```swift
var task = try app.store.createTask(laneId: laneID, title: title, atTop: false)
```

The interesting bit is that the [implementation of `create_task`](https://github.com/Nikhiladiga/openboard/blob/c51f4b9bf1d5175c763781ab203aef6b91520a78/core/src/store.rs#L355) is in Rust. It checks the title, assigns a task number and, since I passed `false` for `atTop`, adds the task to the bottom of the lane.

This is where **UniFFI** comes in. It generates the Swift bindings that let me call `create_task` as `createTask` and get a `TaskItem` back. That was the part I recognised from working with Objective-C in Swift. I knew what to look for on the Swift side even though I was still figuring out what the Rust code did.

> Full disclosure, Claude Fable 5.2 & GPT 6.3 Astra wrote most of the code for this port. My experience with Swift and native bindings helped me understand how the pieces fit together, but I wasn't sitting here writing Rust from scratch 😅

## Building the iPhone app 🛠️

On a Mac, you’ll need the full Xcode app (version 26 or later), [Rust via rustup](https://rustup.rs/) and XcodeGen. Open Xcode once to finish setup. With Homebrew installed, run the following in Terminal.

```sh
git clone https://github.com/Nikhiladiga/openboard.git
cd openboard
brew install xcodegen
./ios/build.sh
```

That produces an unsigned `dist/OpenBoard.ipa`. If you just want to try the UI, run `./ios/build.sh --xcode` instead, pick an iPhone Simulator in Xcode and press Run.

Here’s what [the build script](https://github.com/Nikhiladiga/openboard/blob/main/ios/build.sh) does.

### Generating the Swift bindings

The script builds the Rust core for the Mac. UniFFI reads the compiled library and generates a Swift file, a C header and a module map. That Swift file, `OpenBoardCore.swift`, is where you’ll find the `createTask` method from earlier.

### Compiling Rust for iOS

The script runs this command from the `core` directory to build the Rust core for the iPhone.

```sh
IPHONEOS_DEPLOYMENT_TARGET=17.0 cargo rustc --release --lib \
  --target aarch64-apple-ios --crate-type staticlib
```

I went with a static library because a dynamic one on iOS would need its own signature. The static library gets linked into the app and we handle the signing later.

### Generating the Xcode project

I didn’t want to maintain an `.xcodeproj` by hand. XcodeGen creates it from [a short YAML file](https://github.com/Nikhiladiga/openboard/blob/main/ios/project.yml) listing the sources, generated bindings and path to the static library.

### Packaging the IPA

To build the app without signing it, the script passes `CODE_SIGNING_ALLOWED=NO` and `CODE_SIGNING_REQUIRED=NO` to `xcodebuild`. An IPA is a ZIP archive with the app inside a folder named `Payload`. The script copies the unsigned app there and zips it. Mine came to just 1.7 MB!

## What I changed for the phone 📲

The Mac app has a sidebar, a command palette and a keyboard shortcut for practically everything. I had to figure out how much of that I could show on a much smaller screen.

The biggest change was the board. On the Mac I can see several lanes at once.

![OpenBoard on macOS shows the project sidebar alongside the To Do, In Progress, In Review and Done lanes.](./openboard-mac.webp)
_OpenBoard on macOS. Screenshot from the [project’s README](https://github.com/igorsyrbu/openboard/tree/b289281b074eae6cede58705a780afcb9c317044#readme)._

On the phone the board scrolls horizontally. Each lane takes up to roughly 85% of the available width, leaving a little bit of the next lane visible so you know there's more to swipe through.

You can swipe between lanes, scroll through cards in each lane and hold a card to drag it around. If the lane I want to move a card to is off-screen, I can simply long-press the card and select **Move To**.

I also have a Home screen that shows what’s overdue, due this week and in progress across all my projects.

I started with projects, lanes and work items, then added pins, themes, search and the archive once the basics felt right.

## Sync through a database I own 🔄

I could now add an idea on my phone. The trouble was that my Mac still knew nothing about it🤦🏽‍♂️. 

I needed a way to sync changes between both the devices. If I **add/update/delete** ideas from my phone, I wanted those changes reflected on my Mac and vice-versa.

I forked OpenBoard early. The project has since added [connectors](https://github.com/igorsyrbu/openboard#connectors), including one that syncs boards through an S3-compatible bucket. If you’re starting today, look at those first.

Since OpenBoard already uses SQLite, I decided to use [Turso](https://turso.tech), a hosted SQLite-compatible database powered by libSQL. Its free plan was more than enough for me and I could reuse the existing database code.

![Each SwiftUI app calls the Rust core through UniFFI, stores data in local SQLite and syncs independently with Turso over HTTP.](./sync.png)
_Both devices run their own copy of the core and share the same Swift code for talking to Turso._

Say I add a card on my phone while I’m offline. SQLite saves it locally, and a trigger records the changed row in a table called `sync_change`. When the phone reconnects, it pulls changes from the other device, then pushes its own. Turso stores each record as JSON in a table called `ob_row`. The next time my Mac pulls, the card appears on my board.

If you've ever worked on multi-device sync, you know there'll always be problems with conflicts. Since this is for a single user I did not want to over-engineer this and I decided to go with **last-write-wins**. There’s also a repair step for things like two offline devices assigning the same number to different work items.

The Rust core has no HTTP client. Each app hands it [the same Swift transport](https://github.com/Nikhiladiga/openboard/blob/main/Sources/OpenBoard/TursoTransport.swift). That lets me [test sync](https://github.com/Nikhiladiga/openboard/blob/main/core/src/sync.rs) with several local stores and an in-memory stand-in for Turso. One test makes random changes across three devices.

To try sync, build the Mac app from my fork too. Create a Turso database and paste its URL and token into **Settings → Data → Sync** on the Mac and **Settings → Sync** on the iPhone.

![OpenBoard’s iPhone sync settings with empty fields for the Turso database URL and token.](./turso-settings.jpg)
_The same database URL and token go on both devices._

On my setup, a change goes out a few seconds after I make it. Changes from the other device show up within half a minute, or when I pull down on Home.

Since I'm relying on timestamps to resolve conflicts, I have automatic date and time enabled on all my devices. The token is also stored in the local data file, so be careful about sharing it or accidentally committing it to GitHub.

## Installing it with Sideloadly 📦

This was a golden find for me 💛

Back when I was daily driving Android, I loved side-loading apps and playing around with modded APKs. So when I switched to iOS, I was a little disappointed by the lack of that same freedom.

 [Sideloadly](https://sideloadly.io/) signs the unsigned IPA using your Apple Account and installs it on your phone. A free account is enough for this.

![Sideloadly on macOS with my iPhone selected and personal identifiers obscured.](./sideloadly.png)
_My iPhone connected to Sideloadly._

1. Connect the iPhone by USB and trust the Mac when prompted.
2. Drag `dist/OpenBoard.ipa` onto Sideloadly.
3. Select your phone, enter your Apple Account, check that automatic refresh is enabled and press **Start**.
4. On the iPhone, trust your developer profile under **Settings → General → VPN & Device Management**.
5. On iOS 16 or later, enable **Settings → Privacy & Security → Developer Mode** if needed. Follow the prompts to restart and confirm.

I also have some other modded IPAs that shall remain unnamed installed on my phone 😉

## The seven-day limit ⏳

When I [built my dad a Kannada astrology app](/articles/i-built-my-dad-a-kannada-astrology-app-for-his-phone/), I ran into this same problem. I didn’t want my family to depend on me to keep their apps running, so I shipped a PWA. For a tool I use myself, I’m happy to let my Mac do the upkeep.

With a free Apple Account, [Apple limits you to three apps per device](https://developer.apple.com/help/account/basics/about-your-developer-account) and the provisioning profile expires after seven days. Sideloadly’s background daemon can refresh the app before that happens.

For Wi-Fi refresh, connect the phone by USB, select it in Finder, open **General**, tick **Show this iPhone when on Wi-Fi** and click **Apply**.

![Finder’s General tab with the unchecked “Show this iPhone when on Wi-Fi” option outlined in yellow.](./finder-wifi.png)
_You’ll find the checkbox under Options, just below Backups._

Leave the daemon running. The main Sideloadly window can stay closed. The Mac needs to be on and able to detect the phone over USB or on the same Wi-Fi network.

If I’m travelling, I refresh manually before leaving. If I miss a refresh, the app won’t open until I sign it again. I keep a backup and [install over the existing app with the same Apple Account and bundle ID](https://sideloadly.io/faq). Don’t delete the app first. Anything that hasn’t synced yet may exist only on the phone.

## It was worth the hassle 🥸

I finally have my **Add** button.

By the time I get back to my desk, the idea is already on my board. I don’t have to remember to go through Notes. OpenBoard also has a CLI and an MCP server, so I can ask an AI agent on my Mac to work on the task. When the agent moves the card, I can see that on my phone too.

The part I’d borrow for my next project is how Igor organised OpenBoard. I had to figure out how to drag a card with my thumb. What happens to the card once I drop it into another lane? Igor had already taken care of that in Rust.

Thanks to Igor Syrbu for [OpenBoard](https://github.com/igorsyrbu/openboard), to Turso for the free plan and to Sideloadly for getting the app onto my phone. [My fork](https://github.com/Nikhiladiga/openboard) is a personal project and isn’t affiliated with or endorsed by any of them.
