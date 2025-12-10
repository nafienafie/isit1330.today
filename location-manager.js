// Location Manager - Handle location search, geolocation, and timezone lookup
// Dependencies: CITIES array (from cities-data.js)

(function() {
  'use strict';

  /**
   * Search cities by name (case-insensitive)
   * @param {string} query - Search string
   * @returns {Array} Array of matching city objects (max 10 results)
   */
  function searchCities(query) {
    if (!query || typeof query !== 'string') return [];
    
    const lowerQuery = query.toLowerCase().trim();
    if (lowerQuery.length === 0) return [];
    
    return CITIES.filter(city => 
      city.name.toLowerCase().includes(lowerQuery) ||
      city.country.toLowerCase().includes(lowerQuery)
    ).slice(0, 10);
  }

  /**
   * Get current location using browser geolocation
   * @returns {Promise} Promise resolving to {lat, lon}
   */
  function getCurrentLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation not supported'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        position => resolve({
          lat: position.coords.latitude,
          lon: position.coords.longitude
        }),
        error => {
          let errorMessage = 'Unable to get location';
          switch(error.code) {
            case error.PERMISSION_DENIED:
              errorMessage = 'Location access denied';
              break;
            case error.POSITION_UNAVAILABLE:
              errorMessage = 'Location information unavailable';
              break;
            case error.TIMEOUT:
              errorMessage = 'Location request timeout';
              break;
          }
          reject(new Error(errorMessage));
        },
        {
          timeout: 10000,
          enableHighAccuracy: false
        }
      );
    });
  }

  /**
   * Get timezone from coordinates using BigDataCloud API
   * @param {number} lat - Latitude
   * @param {number} lon - Longitude
   * @returns {Promise} Promise resolving to timezone object with timeZone field
   */
  function getTimezoneFromCoords(lat, lon) {
    return new Promise((resolve, reject) => {
      if (typeof lat !== 'number' || typeof lon !== 'number' || isNaN(lat) || isNaN(lon)) {
        reject(new Error('Invalid coordinates provided'));
        return;
      }
      
      // Try BigDataCloud API first
      const url = `https://api.bigdatacloud.net/data/timezone-by-location?latitude=${lat}&longitude=${lon}`;
      
      console.log('Fetching timezone from:', url);
      
      // First attempt
      fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      })
        .then(response => {
          console.log('Timezone API response status:', response.status);
          if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
          }
          return response.json();
        })
        .then(data => {
          console.log('Timezone API response data:', data);
          // Check for timeZone field (case-insensitive) - BigDataCloud uses 'ianaTimeZone'
          const timezone = data.ianaTimeZone || data.timeZone || data.timezone || data.iana_timezone;
          if (timezone) {
            console.log('Found timezone:', timezone);
            resolve({ timeZone: timezone });
          } else {
            console.error('Timezone not found in response. Available fields:', Object.keys(data));
            // Try alternative API as fallback
            return getTimezoneFallback(lat, lon);
          }
        })
        .catch(error => {
          console.warn('First timezone API attempt failed, trying fallback...', error);
          // Try fallback API, and if that fails, use estimation
          getTimezoneFallback(lat, lon)
            .then(resolve)
            .catch(fallbackError => {
              console.warn('All timezone APIs failed, using estimation:', fallbackError);
              // Last resort: estimate from longitude
              try {
                const estimatedTimezone = estimateTimezoneFromLongitude(lon);
                console.log('Using estimated timezone:', estimatedTimezone);
                resolve({ timeZone: estimatedTimezone });
              } catch (estError) {
                reject(new Error(`Failed to get timezone: ${fallbackError.message}`));
              }
            });
        });
    });
  }

  /**
   * Fallback timezone lookup using Geonames API
   */
  function getTimezoneFallback(lat, lon) {
    return new Promise((resolve, reject) => {
      // Try Geonames API (free, no key required, but demo username has rate limits)
      // Using a more reliable endpoint
      const geonamesUrl = `https://secure.geonames.org/timezoneJSON?lat=${lat}&lng=${lon}&username=demo`;
      
      console.log('Trying Geonames fallback:', geonamesUrl);
      
      fetch(geonamesUrl, {
        method: 'GET',
        mode: 'cors',
        headers: {
          'Accept': 'application/json'
        }
      })
        .then(response => {
          console.log('Geonames response status:', response.status);
          if (!response.ok) {
            // Geonames might return 200 even with errors, check the JSON
            return response.json().then(data => {
              if (data.status && data.status.message) {
                throw new Error(`Geonames error: ${data.status.message}`);
              }
              return data;
            });
          }
          return response.json();
        })
        .then(data => {
          console.log('Geonames response data:', data);
          if (data.status && data.status.message) {
            reject(new Error(`Geonames API error: ${data.status.message}`));
            return;
          }
          if (data.timezoneId) {
            resolve({ timeZone: data.timezoneId });
          } else if (data.timezone) {
            resolve({ timeZone: data.timezone });
          } else {
            // Last resort: try to estimate timezone from longitude
            const estimatedTimezone = estimateTimezoneFromLongitude(lon);
            console.warn('Could not get timezone from APIs, using estimated timezone:', estimatedTimezone);
            resolve({ timeZone: estimatedTimezone });
          }
        })
        .catch(error => {
          console.error('Geonames fallback failed:', error);
          // Last resort: estimate from longitude
          try {
            const estimatedTimezone = estimateTimezoneFromLongitude(lon);
            console.warn('Using estimated timezone as last resort:', estimatedTimezone);
            resolve({ timeZone: estimatedTimezone });
          } catch (estError) {
            reject(new Error(`Failed to get timezone: ${error.message}`));
          }
        });
    });
  }

  /**
   * Estimate timezone from longitude (fallback only)
   * This is a rough estimation and not accurate, but better than nothing
   */
  function estimateTimezoneFromLongitude(lon) {
    // Rough timezone estimation based on longitude
    // Each 15 degrees of longitude ≈ 1 hour timezone offset
    const offsetHours = Math.round(lon / 15);
    
    // Common timezone mappings (this is very approximate)
    const timezoneMap = {
      '-12': 'Pacific/Midway',
      '-11': 'Pacific/Honolulu',
      '-10': 'America/Anchorage',
      '-9': 'America/Los_Angeles',
      '-8': 'America/Los_Angeles',
      '-7': 'America/Denver',
      '-6': 'America/Chicago',
      '-5': 'America/New_York',
      '-4': 'America/Halifax',
      '-3': 'America/Sao_Paulo',
      '-2': 'Atlantic/South_Georgia',
      '-1': 'Atlantic/Azores',
      '0': 'Europe/London',
      '1': 'Europe/Paris',
      '2': 'Europe/Athens',
      '3': 'Europe/Moscow',
      '4': 'Asia/Dubai',
      '5': 'Asia/Karachi',
      '6': 'Asia/Dhaka',
      '7': 'Asia/Bangkok',
      '8': 'Asia/Shanghai',
      '9': 'Asia/Tokyo',
      '10': 'Australia/Sydney',
      '11': 'Pacific/Auckland',
      '12': 'Pacific/Auckland'
    };
    
    const key = offsetHours.toString();
    return timezoneMap[key] || 'UTC';
  }

  /**
   * Select and store a location for use by other modules
   * @param {Object} locationObj - Location object with name, country, lat, lon, timezone
   */
  function selectLocation(locationObj) {
    if (!locationObj || !locationObj.lat || !locationObj.lon || !locationObj.timezone) {
      throw new Error('Invalid location object. Must have lat, lon, and timezone.');
    }
    
    window.selectedLocation = {
      name: locationObj.name || 'Unknown Location',
      country: locationObj.country || '',
      lat: locationObj.lat,
      lon: locationObj.lon,
      timezone: locationObj.timezone
    };
  }

  // Export functions
  window.LocationManager = {
    searchCities: searchCities,
    getCurrentLocation: getCurrentLocation,
    getTimezoneFromCoords: getTimezoneFromCoords,
    selectLocation: selectLocation,
    estimateTimezoneFromLongitude: estimateTimezoneFromLongitude
  };

})();

