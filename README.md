# Road Trip Planner

Plan a road trip on your computer, then send it to your old Garmin. Bc typing addresses on a GPS w/ your finger is a punishment.

I made this after Garmin BaseCamp crashed several times. Couldn't even type in the origin address. I was running it locally on my computer for a while but it's easier to have it availble on multiple devices. So we're here now

## What it does

- Search for stops, click the map, or paste a Google Maps link
- Drag stops around, or hit **Auto arrange** & let it find the fastest order
- Pin your last stop so everything else goes in the middle
- Set when you're heading out + how long you're staying at each stop, & it tells you when you'll get there
- Adds extra time for rush hour near big cities
- Timeline goes green to red the longer you drive w/ no break. Go stretch.
- Saves a `.gpx` file for your GPS
- Installs like an app on your computer or phone

## Getting a trip onto your Garmin

1. Hit **Save trip for GPS (.gpx)**
2. Plug in your GPS & drop the file in its `GPX` folder
3. Unplug it, then open **Apps > Trip Planner**
4. Not there? Give it a few min, or look for an Import button

I built this for a nüvi 2689. Other Garmins w/ Trip Planner should work too, but I only have the one. if you test it and it works on your gps (garmin or otherwise) then fantastic! i'll add a list below of working GPS's

## Running it

You can go to [the github page for it](https://foghound.github.io/road-trip-planner/) and add your trip there.

### To run it locally on your machine:

No build step, no installs, no `node_modules` the size of a small moon. It's just HTML, CSS & JS.

Open `index.html` in Chrome or Edge & you're good. If you want the installable app version, it has to be on a real site (GitHub Pages works) or a local server:

```
python -m http.server
```

Then go to `http://localhost:8000`.

## Stuff to know

- **The traffic is a guess.** It's a rule of thumb, not live data. There's a link to check the real thing in Google Maps.
- **Your GPS picks its own roads.** The stops carry over, but the route & times might not match.
- **Trips stay in your browser.** No account, no server, no syncing. Save the `.gpx` if you want to keep it or move it.
- **Searches do go out to the internet.** What you type goes to Photon & the US Census, & your stops go to OSRM for drive times.
- **Satellite view is US only.**
- Everything runs on free public services. Pls be nice to them.

## Built with

- [MapLibre GL JS](https://maplibre.org/) for the map (license is in `maplibre-LICENSE.txt`)
- [OpenFreeMap](https://openfreemap.org/) & [OpenMapTiles](https://www.openmaptiles.org/) for roads, water & labels
- [OpenStreetMap](https://www.openstreetmap.org/copyright) for the map data, © OpenStreetMap contributors
- [USGS](https://www.usgs.gov/) for satellite pics
- Mapzen terrain tiles for the hills
- [Photon](https://photon.komoot.io/) & the [US Census geocoder](https://geocoding.geo.census.gov/) for search
- [OSRM](https://project-osrm.org/) for drive times
- Icons from [SVG Repo](https://www.svgrepo.com/) (CC0)

Not affiliated w/ Garmin. Especially not since my Fenix called me unproductive this morning.