
import { useEffect, useMemo, useState } from "react";
import {
  Search, MapPin, Heart, Phone, Globe, Clock,
  Navigation, Map as MapIcon, List, Coffee,
  Utensils, Cake, RefreshCw, LocateFixed, X
} from "lucide-react";

import {
  MapContainer, TileLayer, Marker, Popup, useMap
} from "react-leaflet";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";

const NASHIK = [19.9975, 73.7898];

const FAV_KEY = "cafecompass-favorites";
const CACHE_KEY = "cafecompass-nashik-places-v4";

const FALLBACK_PHOTOS = {
  cafes:
    "https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=900&q=85",

  breakfast:
    "https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?auto=format&fit=crop&w=900&q=85",

  lunch:
    "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85",

  desserts:
    "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=85",
};

const CATEGORIES = [
  { id: "all", label: "All places", icon: Utensils },
  { id: "cafes", label: "Cafes", icon: Coffee },
  { id: "breakfast", label: "Breakfast", icon: Utensils },
  { id: "lunch", label: "Lunch", icon: Utensils },
  { id: "desserts", label: "Desserts", icon: Cake },
  { id: "favourites", label: "Favourites", icon: Heart },
];

const OVERPASS_QUERY = `
[out:json][timeout:90];
(
  nwr(19.90,73.68,20.10,73.95)
    ["name"]
    ["amenity"~"^(cafe|restaurant|fast_food|food_court|ice_cream)$"];

  nwr(19.90,73.68,20.10,73.95)
    ["name"]
    ["shop"~"^(bakery|confectionery|coffee|ice_cream|deli|pastry)$"];

  nwr(19.90,73.68,20.10,73.95)
    ["name"]
    ["cuisine"];
);
out center tags;
`;

const markerIcon = new L.DivIcon({
  className: "custom-map-marker",
  html: '<div class="map-marker-dot"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

function getFallbackPhoto(category) {
  return FALLBACK_PHOTOS[category] || FALLBACK_PHOTOS.cafes;
}

function getCategory(tags) {
  const amenity = (tags.amenity || "").toLowerCase();
  const shop = (tags.shop || "").toLowerCase();
  const name = (tags.name || "").toLowerCase();
  const cuisine = (tags.cuisine || "").toLowerCase();

  const text = `${name} ${cuisine}`;

  if (
    amenity === "ice_cream" ||
    ["bakery", "confectionery", "ice_cream", "pastry"].includes(shop) ||
    /dessert|cake|pastry|sweet|ice cream|chocolate|mithai/.test(text)
  ) {
    return "desserts";
  }

  if (
    amenity === "cafe" ||
    shop === "coffee" ||
    /\bcafe\b|\bcoffee\b/.test(name)
  ) {
    return "cafes";
  }

  if (
    /breakfast|brunch|poha|misal|idli|dosa|paratha|pancake|vada pav/.test(text)
  ) {
    return "breakfast";
  }

  return "lunch";
}

function getAddress(tags) {
  if (tags["addr:full"]) return tags["addr:full"];

  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:place"],
    tags["addr:neighbourhood"],
    tags["addr:suburb"],
    tags["addr:city"] || "Nashik",
    tags["addr:postcode"],
  ].filter(Boolean);

  return parts.length
    ? [...new Set(parts)].join(", ")
    : "Full address not available on OpenStreetMap";
}

function getCoordinates(element) {
  return {
    lat: element.lat ?? element.center?.lat,
    lon: element.lon ?? element.center?.lon,
  };
}

function normalizePlaces(elements) {
  const seen = new Set();

  return elements
    .map((element) => {
      const tags = element.tags || {};
      const coordinates = getCoordinates(element);

      if (
        !tags.name ||
        !Number.isFinite(coordinates.lat) ||
        !Number.isFinite(coordinates.lon)
      ) {
        return null;
      }

      const id = `${element.type}-${element.id}`;

      const key =
        `${tags.name.toLowerCase()}-${coordinates.lat.toFixed(4)}-${coordinates.lon.toFixed(4)}`;

      if (seen.has(key)) return null;

      seen.add(key);

      const category = getCategory(tags);

      const photo =
        tags.image?.startsWith("http")
          ? tags.image
          : tags.wikimedia_commons
            ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(tags.wikimedia_commons.replace(/^File:/, ""))}`
            : "";

      return {
        id,
        name: tags.name,
        lat: coordinates.lat,
        lon: coordinates.lon,
        category,
        address: getAddress(tags),
        phone: tags.phone || tags["contact:phone"] || "",
        website: tags.website || tags["contact:website"] || "",
        hours: tags.opening_hours || "",
        cuisine: tags.cuisine || "",
        menu: tags.menu || tags["contact:menu"] || "",
        photo,
      };
    })
    .filter(Boolean);
}

function distanceBetween(lat1, lon1, lat2, lon2) {
  const toRad = (value) => (value * Math.PI) / 180;

  const R = 6371;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
    Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function MapMover({ position }) {
  const map = useMap();

  useEffect(() => {
    map.setView(position, 14);
  }, [map, position]);

  return null;
}

function PlaceCard({
  place,
  favourite,
  onFavourite,
  userLocation,
}) {
  const fallbackPhoto = getFallbackPhoto(place.category);

  const [imageSrc, setImageSrc] = useState(
    place.photo || fallbackPhoto
  );

  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageSrc(place.photo || fallbackPhoto);
    setImageFailed(false);
  }, [place.photo, fallbackPhoto]);

  const distance = userLocation
    ? distanceBetween(
        userLocation[0],
        userLocation[1],
        place.lat,
        place.lon
      )
    : null;

  const directionsUrl =
    `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`;

  function handleImageError() {
    if (imageSrc !== fallbackPhoto) {
      setImageSrc(fallbackPhoto);
    } else {
      setImageFailed(true);
    }
  }

  return (
    <article className="place-card">

      <div className="place-photo">

        {!imageFailed ? (
          <img
            src={imageSrc}
            alt={`${place.name} ${place.category}`}
            loading="lazy"
            onError={handleImageError}
          />
        ) : (
          <div className="photo-placeholder">
            <Coffee size={35} />
            <span>{place.name}</span>
          </div>
        )}

        <button
          className={`favourite-button ${favourite ? "active" : ""}`}
          onClick={() => onFavourite(place.id)}
          aria-label="Toggle favourite"
        >
          <Heart
            size={19}
            fill={favourite ? "currentColor" : "none"}
          />
        </button>

        <span className="place-category">
          {place.category}
        </span>

      </div>

      <div className="place-details">

        <h3>{place.name}</h3>

        {place.cuisine && (
          <p className="cuisine-text">
            {place.cuisine.replaceAll(";", " · ")}
          </p>
        )}

        <p className="address-line">
          <MapPin size={16} />
          <span>{place.address}</span>
        </p>

        {distance !== null && (
          <p className="distance-text">
            <Navigation size={14} />
            {distance.toFixed(1)} km away
          </p>
        )}

        <div className="place-information">

          {place.hours && (
            <span>
              <Clock size={14} />
              {place.hours}
            </span>
          )}

          {place.menu ? (
            <a
              href={place.menu}
              target="_blank"
              rel="noreferrer"
            >
              View menu
            </a>
          ) : (
            <span className="muted-info">
              Menu not listed online
            </span>
          )}

        </div>

        <div className="place-actions">

          <a
            className="direction-link"
            href={directionsUrl}
            target="_blank"
            rel="noreferrer"
          >
            <Navigation size={16} />
            Directions
          </a>

          {place.phone && (
            <a
              href={`tel:${place.phone}`}
              title="Call"
            >
              <Phone size={17} />
            </a>
          )}

          {place.website && (
            <a
              href={place.website}
              target="_blank"
              rel="noreferrer"
              title="Website"
            >
              <Globe size={17} />
            </a>
          )}

        </div>

      </div>
    </article>
  );
}

function App() {
  const [places, setPlaces] = useState([]);

  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [view, setView] = useState("list");

  const [favourites, setFavourites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(FAV_KEY)) || [];
    } catch {
      return [];
    }
  });

  const [userLocation, setUserLocation] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  async function loadPlaces(force = false) {
    setLoading(true);
    setError("");

    if (!force) {
      try {
        const cached = JSON.parse(
          localStorage.getItem(CACHE_KEY) || "null"
        );

        if (
          cached?.places?.length &&
          Date.now() - cached.timestamp < 6 * 60 * 60 * 1000
        ) {
          setPlaces(cached.places);
          setLastUpdated("Showing recently saved results");
          setLoading(false);
          return;
        }
      } catch {
        // Ignore damaged cache.
      }
    }

    const endpoints = [
      "https://overpass-api.de/api/interpreter",
      "https://overpass.kumi.systems/api/interpreter",
      "https://overpass.private.coffee/api/interpreter",
    ];

    let result = null;

    for (const endpoint of endpoints) {
      try {
        const controller = new AbortController();

        const timeout = setTimeout(
          () => controller.abort(),
          35000
        );

        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: `data=${encodeURIComponent(OVERPASS_QUERY)}`,
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (!response.ok) continue;

        const data = await response.json();

        if (data.elements?.length) {
          result = normalizePlaces(data.elements);
          break;
        }

      } catch {
        // Try next server.
      }
    }

    if (result?.length) {
      setPlaces(result);

      setLastUpdated("Data from OpenStreetMap");

      try {
        localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({
            places: result,
            timestamp: Date.now(),
          })
        );
      } catch {
        // Ignore storage errors.
      }

    } else {
      setError(
        "Places could not be loaded. Please check your internet connection and try again."
      );
    }

    setLoading(false);
  }

  useEffect(() => {
    loadPlaces();
  }, []);

  useEffect(() => {
    localStorage.setItem(
      FAV_KEY,
      JSON.stringify(favourites)
    );
  }, [favourites]);

  function toggleFavourite(id) {
    setFavourites((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  function findMe() {
    if (!navigator.geolocation) {
      setError("Your browser does not support location.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation([
          position.coords.latitude,
          position.coords.longitude,
        ]);

        setView("map");
      },

      () => {
        setError(
          "Location permission was not allowed. Please enable it in your browser."
        );
      },

      {
        enableHighAccuracy: true,
        timeout: 12000,
      }
    );
  }

  const filteredPlaces = useMemo(() => {
    let result = [...places];

    if (category === "favourites") {
      result = result.filter((place) =>
        favourites.includes(place.id)
      );
    } else if (category !== "all") {
      result = result.filter(
        (place) => place.category === category
      );
    }

    const query = search.trim().toLowerCase();

    if (query) {
      result = result.filter((place) =>
        [
          place.name,
          place.address,
          place.cuisine,
          place.category,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)
      );
    }

    if (userLocation) {
      result.sort((a, b) =>
        distanceBetween(
          userLocation[0],
          userLocation[1],
          a.lat,
          a.lon
        ) -
        distanceBetween(
          userLocation[0],
          userLocation[1],
          b.lat,
          b.lon
        )
      );
    }

    return result;
  }, [
    places,
    category,
    favourites,
    search,
    userLocation,
  ]);

  const currentCategory =
    CATEGORIES.find((item) => item.id === category)?.label ||
    "All places";

  return (
    <div className="app">

      <nav className="navbar">

        <a href="#home" className="brand">
          <span className="brand-icon">
            <Coffee size={22} />
          </span>

          <span>
            Cafe<span>Compass</span>
          </span>
        </a>

        <div className="nav-links">

          <a href="#discover">Discover</a>
          <a href="#places">Explore places</a>

          <button
            className="nav-favourite"
            onClick={() => setCategory("favourites")}
          >
            <Heart size={16} />
            Favourites
          </button>

        </div>
      </nav>

      <main id="home">

        <section className="hero">

          <div className="hero-content">

            <span className="eyebrow">
              YOUR NASHIK FOOD GUIDE
            </span>

            <h1>
              Find your next
              <br />
              <em>favourite corner.</em>
            </h1>

            <p>
              From your morning coffee to your favourite dessert,
              discover places worth stepping out for.
            </p>

            <div className="hero-search">

              <Search size={20} />

              <input
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search cafes, food or localities..."
              />

              {search && (
                <button
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  <X size={18} />
                </button>
              )}

            </div>

            <button
              className="location-button"
              onClick={findMe}
            >
              <LocateFixed size={17} />
              Find places near me
            </button>

          </div>

          <div className="hero-image">

            <img
              src="https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=1200&q=85"
              alt="Coffee shop interior"
            />

          </div>

        </section>

        <section
          className="discover-section"
          id="discover"
        >

          <div className="section-heading">

            <div>
              <span className="eyebrow">
                EXPLORE NASHIK
              </span>

              <h2>What are you craving?</h2>
            </div>

            <button
              className="refresh-button"
              onClick={() => loadPlaces(true)}
              disabled={loading}
            >
              <RefreshCw
                size={16}
                className={loading ? "spinning" : ""}
              />

              Refresh places
            </button>

          </div>

          <div className="category-list">

            {CATEGORIES.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  className={`category-button ${
                    category === item.id ? "selected" : ""
                  }`}
                  onClick={() => setCategory(item.id)}
                >
                  <Icon size={18} />

                  {item.label}

                  {item.id === "favourites" &&
                    favourites.length > 0 && (
                      <span className="favourite-count">
                        {favourites.length}
                      </span>
                    )}
                </button>
              );
            })}

          </div>

        </section>

        <section
          className="places-section"
          id="places"
        >

          <div className="places-heading">

            <div>

              <span className="eyebrow">
                THE LOCAL DIRECTORY
              </span>

              <h2>{currentCategory} in Nashik</h2>

              <p>
                {loading
                  ? "Finding places around Nashik..."
                  : `${filteredPlaces.length} places found`}

                {lastUpdated && !loading
                  ? ` · ${lastUpdated}`
                  : ""}
              </p>

            </div>

            <div className="view-switch">

              <button
                className={view === "list" ? "active" : ""}
                onClick={() => setView("list")}
              >
                <List size={17} />
                List
              </button>

              <button
                className={view === "map" ? "active" : ""}
                onClick={() => setView("map")}
              >
                <MapIcon size={17} />
                Map
              </button>

            </div>

          </div>

          {error && (
            <div className="error-message">
              <p>{error}</p>

              <button onClick={() => loadPlaces(true)}>
                Try again
              </button>
            </div>
          )}

          {loading && (
            <div className="loading-state">

              <div className="loader"></div>

              <h3>Exploring Nashik...</h3>

              <p>
                Finding cafes, food places and dessert spots.
              </p>

            </div>
          )}

          {!loading &&
            !error &&
            filteredPlaces.length === 0 && (
              <div className="empty-state">

                <Coffee size={35} />

                <h3>No places found</h3>

                <p>
                  Try another category or search term.
                </p>

                <button
                  onClick={() => {
                    setCategory("all");
                    setSearch("");
                  }}
                >
                  Show all places
                </button>

              </div>
            )}

          {!loading &&
            filteredPlaces.length > 0 &&
            view === "list" && (
              <div className="places-grid">

                {filteredPlaces.map((place) => (
                  <PlaceCard
                    key={place.id}
                    place={place}
                    favourite={favourites.includes(place.id)}
                    onFavourite={toggleFavourite}
                    userLocation={userLocation}
                  />
                ))}

              </div>
            )}

          {!loading &&
            filteredPlaces.length > 0 &&
            view === "map" && (
              <div className="map-wrapper">

                <MapContainer
                  center={userLocation || NASHIK}
                  zoom={13}
                  scrollWheelZoom
                  className="places-map"
                >

                  <MapMover
                    position={userLocation || NASHIK}
                  />

                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  {userLocation && (
                    <Marker position={userLocation}>
                      <Popup>You are here</Popup>
                    </Marker>
                  )}

                  {filteredPlaces.map((place) => (
                    <Marker
                      key={place.id}
                      position={[place.lat, place.lon]}
                      icon={markerIcon}
                    >
                      <Popup>

                        <strong>{place.name}</strong>

                        <p>{place.address}</p>

                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Get directions
                        </a>

                      </Popup>
                    </Marker>
                  ))}

                </MapContainer>

              </div>
            )}

        </section>

      </main>

      <footer className="footer">

        <a href="#home" className="brand">

          <span className="brand-icon">
            <Coffee size={20} />
          </span>

          <span>
            Cafe<span>Compass</span>
          </span>

        </a>

        <p>
          Made for people who love discovering good food in Nashik.
        </p>

        <small>
          Place information is sourced from OpenStreetMap.
        </small>

      </footer>

    </div>
  );
}

export default App;
