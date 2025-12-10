// Geocode.maps.co API configuration
const GEOCODE_API_KEY = '692f8f6bd5e33118927586mgh9468f5';

let userLongitude = null;
let userLatitude = null;
let updateInterval = null; // Store interval ID to prevent multiple intervals
let nextLSTCalculated = false; // Flag to track if next LST list has been calculated
let currentGMST = null; // Store current GMST value for formula display
let currentLST = null; // Store current LST value for formula display

// Target LST management (default: 13:30 = 13.5 hours)
let targetLST = 13.5; // Default target LST in decimal hours
window.targetLST = targetLST; // Make globally accessible for other scripts

// Load target LST from localStorage on page load
function loadTargetLST() {
  const saved = localStorage.getItem('targetLST');
  if (saved !== null) {
    const parsed = parseFloat(saved);
    if (!isNaN(parsed) && parsed >= 0 && parsed < 24) {
      targetLST = parsed;
      window.targetLST = targetLST; // Update global reference
    }
  }
  // Update input field with current target LST
  updateTargetLSTInput();
}

// Save target LST to localStorage
function saveTargetLST() {
  localStorage.setItem('targetLST', targetLST.toString());
}

// Convert decimal hours to HH:MM format
function formatLSTTime(decimalHours) {
  const hours = Math.floor(decimalHours);
  const minutes = Math.round((decimalHours - hours) * 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

// Convert HH:MM format to decimal hours
function parseLSTTime(timeString) {
  const match = timeString.match(/^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/);
  if (!match) return null;
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  return hours + minutes / 60;
}

// Update target LST input field display
function updateTargetLSTInput() {
  const input = document.getElementById('targetLSTInputField');
  if (input) {
    input.value = formatLSTTime(targetLST);
  }
  // Update the display text
  const display = document.getElementById('currentTargetLSTDisplay');
  if (display) {
    display.textContent = formatLSTTime(targetLST);
  }
}

// Update LST heading text to show current target LST
function updateLSTHeading() {
  const heading = document.getElementById('nextLSTHeading');
  if (heading) {
    const targetTime = formatLSTTime(targetLST);
    heading.innerHTML = `<strong>Your ${targetTime} LST schedule for the fortnight ahead</strong>`;
  }
}

// Update target LST and refresh all calculations
function updateTargetLST(newTime) {
  const decimalHours = parseLSTTime(newTime);
  if (decimalHours === null) {
    return false; // Invalid format
  }
  
  targetLST = decimalHours;
  window.targetLST = targetLST; // Update global reference
  saveTargetLST();
  updateTargetLSTInput();
  
  // Reset flag to recalculate next LST times
  nextLSTCalculated = false;
  
  // Update all displays
  if (userLongitude !== null) {
    updateSiderealClock();
  }
  
  // Update heading text
  updateLSTHeading();
  
  // Dispatch event for other scripts to update
  window.dispatchEvent(new CustomEvent('targetLSTUpdated', {
    detail: { targetLST: targetLST }
  }));
  
  return true;
}

// Shared utility functions for window calculations (used by other scripts)
// Check if LST is within target LST ± 1 hour window
function isLSTInWindow(lstHours, targetLST) {
  const windowStart = targetLST - 1;
  const windowEnd = targetLST + 1;
  
  if (windowStart < 0) {
    // Window crosses midnight (e.g., target is 0:30, window is 23:30-1:30)
    return (lstHours >= (24 + windowStart) || lstHours < windowEnd);
  } else if (windowEnd >= 24) {
    // Window crosses midnight (e.g., target is 23:30, window is 22:30-0:30)
    return (lstHours >= windowStart || lstHours < (windowEnd - 24));
  } else {
    // Normal case, no wrap-around
    return (lstHours >= windowStart && lstHours < windowEnd);
  }
}

// Get window boundaries for display formatting
function getWindowBoundaries(targetLST) {
  const windowStart = targetLST - 1;
  const windowEnd = targetLST + 1;
  return {
    start: windowStart < 0 ? 24 + windowStart : windowStart,
    end: windowEnd >= 24 ? windowEnd - 24 : windowEnd,
    startRaw: windowStart,
    endRaw: windowEnd
  };
}

// Check if LST (in minutes) is within target LST ± 1 hour window
function isLSTInWindowMinutes(totalMinutes, targetLST) {
  const windowStartHours = targetLST - 1;
  const windowEndHours = targetLST + 1;
  // Convert to minutes (handle wrap-around)
  const windowStart = windowStartHours < 0 ? (24 + windowStartHours) * 60 : windowStartHours * 60;
  const windowEnd = windowEndHours >= 24 ? (windowEndHours - 24) * 60 : windowEndHours * 60;
  
  if (windowStartHours < 0 || windowEndHours >= 24) {
    // Window crosses midnight
    return totalMinutes >= windowStart || totalMinutes <= windowEnd;
  } else {
    return totalMinutes >= windowStart && totalMinutes <= windowEnd;
  }
}

// Export window calculation utilities to window object for other scripts
window.LSTWindowUtils = {
  isLSTInWindow: isLSTInWindow,
  getWindowBoundaries: getWindowBoundaries,
  isLSTInWindowMinutes: isLSTInWindowMinutes
};

// Detect if user is on a mobile device
function isMobileDevice() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
         (window.matchMedia && window.matchMedia("(max-width: 768px)").matches && 'ontouchstart' in window);
}

// Update blocker message based on device type
function updateBlockerMessage() {
  const messageElement = document.getElementById('locationBlockerMessage');
  if (messageElement) {
    if (isMobileDevice()) {
      messageElement.textContent = 'Please enable Location Services (GPS) in your device settings and refresh the page. 🛰️';
    } else {
      messageElement.textContent = 'Please enable location access in your browser settings and refresh the page.';
    }
  }
}

// Time spoofing for testing
let timeOffsetHours = 0; // Change this to offset time (in hours)
let timeOffsetMinutes = 0; // Change this to offset time (in minutes)

// Helper function to get current time (with optional spoofing)
function getCurrentDate() {
  const now = new Date();
  if (timeOffsetHours !== 0 || timeOffsetMinutes !== 0) {
    const offsetMs = (timeOffsetHours * 60 + timeOffsetMinutes) * 60 * 1000;
    return new Date(now.getTime() + offsetMs);
  }
  return now;
}

// Refresh all displays after time spoofing
function refreshAllDisplays() {
  nextLSTCalculated = false;
  if (userLongitude !== null) {
    updateSiderealClock();
    updateLocalTime();
    updateLocalUTCTime();
  }
}

// Easy function to set spoofed time (call from browser console)
// Example: setSpoofedTime(2, 30) to add 2 hours 30 minutes
// Example: setSpoofedTime(-5, 0) to subtract 5 hours
window.setSpoofedTime = function(hours, minutes = 0) {
  timeOffsetHours = hours || 0;
  timeOffsetMinutes = minutes || 0;
  console.log(`Time spoofed: ${hours >= 0 ? '+' : ''}${hours}h ${minutes >= 0 ? '+' : ''}${minutes}m`);
  refreshAllDisplays();
};

// Reset to real time
window.resetSpoofedTime = function() {
  timeOffsetHours = 0;
  timeOffsetMinutes = 0;
  console.log('Time spoofing reset to real time');
  refreshAllDisplays();
};

// Get user location once on page load
function getUserLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lon = position.coords.longitude;
        const lat = position.coords.latitude;
        console.log('Longitude obtained:', lon); // Debug log
        console.log('Latitude obtained:', lat); // Debug log
        
        initializeLocationUpdates(lat, lon, null, {
          getLocationName: true
        });
      },
      (error) => {
        userLongitude = null;
        userLatitude = null;
        updateLongitudeDisplay(); // Update display to show error state
        updateLocationDisplay('Location unavailable'); // Update location display
        document.getElementById('siderealClock').textContent = 'Location needed';
        const remoteViewMessage = document.getElementById('remoteViewMessage');
        if (remoteViewMessage) {
          remoteViewMessage.textContent = 'Location access needed to calculate LST';
        }
        // Show blocker screen
        const blocker = document.getElementById('locationBlocker');
        if (blocker) {
          updateBlockerMessage();
          blocker.classList.add('active');
        }
        // Show manual location inputs
        showManualLocationInputs();
        console.error('Geolocation error:', error);
      }
    );
  } else {
    userLongitude = null;
    userLatitude = null;
    updateLongitudeDisplay(); // Update display to show not supported state
    updateLocationDisplay('Location unavailable'); // Update location display
    document.getElementById('siderealClock').textContent = 'Geolocation not supported';
    // Show blocker screen
    const blocker = document.getElementById('locationBlocker');
    if (blocker) {
      updateBlockerMessage();
      blocker.classList.add('active');
    }
    // Show manual location inputs
    showManualLocationInputs();
  }
}

// Calculate and display local sidereal time
function updateSiderealClock() {
  if (userLongitude === null) return;

  const now = getCurrentDate();

  // Calculate Julian Date
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const day = now.getUTCDate();
  const hour = now.getUTCHours();
  const minute = now.getUTCMinutes();
  const second = now.getUTCSeconds();

  let a = Math.floor((14 - month) / 12);
  let y = year + 4800 - a;
  let m = month + 12 * a - 3;

  let jdn = day + Math.floor((153 * m + 2) / 5) + 365 * y + 
            Math.floor(y / 4) - Math.floor(y / 100) + 
            Math.floor(y / 400) - 32045;

  let jd = jdn + (hour - 12) / 24 + minute / 1440 + second / 86400;

  // Calculate Greenwich Mean Sidereal Time (GMST)
  let T = (jd - 2451545.0) / 36525;
  let gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 
             0.000387933 * T * T - (T * T * T) / 38710000;

  // Normalize to 0-360 degrees
  gmst = gmst % 360;
  if (gmst < 0) gmst += 360;
  currentGMST = gmst; // Store for formula display

  // Calculate Local Sidereal Time (LST)
  let lst = gmst + userLongitude;
  lst = lst % 360;
  if (lst < 0) lst += 360;
  currentLST = lst; // Store for formula display

  // Convert to hours, minutes, seconds
  let lstHours = lst / 15;
  let hours = Math.floor(lstHours);
  let minutes = Math.floor((lstHours - hours) * 60);
  let seconds = Math.floor(((lstHours - hours) * 60 - minutes) * 60);

  // Format and display
  const timeString = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const clockElement = document.getElementById('siderealClock');
  
  // Determine color based on time window (targetLST ± 1 hour = #B1F8F2, else amber)
  const isInWindow = isLSTInWindow(lstHours, targetLST);
  const clockColor = isInWindow ? '#B1F8F2' : '#FFBB00'; // amber
  
  if (clockElement) {
    clockElement.textContent = timeString;
    clockElement.style.color = clockColor;
  }

  // Update "Your Local Sidereal Time (LST)" small element to match clock color
  const lstLabelElement = document.querySelector('.clock-container > small.amber');
  if (lstLabelElement) {
    lstLabelElement.style.color = clockColor;
  }

  // Update remote view message based on time
  const remoteViewMessage = document.getElementById('remoteViewMessage');
  if (remoteViewMessage) {
    if (isInWindow) {
      remoteViewMessage.innerHTML = 'Now is the best time to remote view.';
    } else {
      // Format window times for display
      const boundaries = getWindowBoundaries(targetLST);
      const windowStartTime = formatLSTTime(boundaries.start);
      const windowEndTime = formatLSTTime(boundaries.end);
      remoteViewMessage.innerHTML = `Not an ideal time to remote view. <br>The best time is between ${windowStartTime} and ${windowEndTime} LST.`;
    }
    // Match clock color
    remoteViewMessage.style.color = clockColor;
  }

  // Calculate total minutes for opacity calculation
  const totalMinutes = hours * 60 + minutes;

  // Update local time display
  updateLocalTime();
  
  // Update local UTC time display
  updateLocalUTCTime();

  // Update formula display
  updateFormulaDisplay(lstHours, hours, minutes, seconds);

  // Calculate and update next 14 occurrences of 13:30 LST (recalculate if time is spoofed)
  if (!nextLSTCalculated || timeOffsetHours !== 0 || timeOffsetMinutes !== 0) {
    calculateNext14LST1330(lstHours, now);
    nextLSTCalculated = true;
  }

  // Dispatch custom event with sidereal time data
  window.dispatchEvent(new CustomEvent('siderealTimeUpdate', {
    detail: { totalMinutes }
  }));
}

// Update local time display
function updateLocalTime() {
  const now = getCurrentDate();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';

  hours = hours % 12;
  hours = hours ? hours : 12;
  hours = String(hours).padStart(2, '0');

  const timeString = `${hours}:${minutes} ${ampm}`;

  updateElement('localTime', (el) => {
    el.textContent = timeString;
  });
}

// Update local UTC time display
function updateLocalUTCTime() {
  const now = getCurrentDate();
  const hours = String(now.getUTCHours()).padStart(2, '0');
  const minutes = String(now.getUTCMinutes()).padStart(2, '0');
  const seconds = String(now.getUTCSeconds()).padStart(2, '0');

  const timeString = `${hours}:${minutes}:${seconds}`;

  updateElement('localUTC', (el) => {
    el.textContent = timeString;
  });
}

// Update longitude display
function updateLongitudeDisplay() {
  if (userLongitude === null) {
    updateElement('localLon', (el) => {
      el.textContent = '---.---';
    });
    return;
  }

  const longitudeString = userLongitude.toFixed(6); // Format to 6 decimal places
  const sign = userLongitude >= 0 ? '+' : '';
  const formattedLongitude = `${sign}${longitudeString}°`;

  updateElement('localLon', (el) => {
    console.log('Updating longitude display to:', formattedLongitude); // Debug log
    el.textContent = formattedLongitude;
  });
}

// Extract location name from display name (fallback)
function extractFromDisplayName(displayName) {
  if (!displayName) return 'Unknown location';
  const parts = displayName.split(',');
  return parts.slice(0, 2).join(', ').trim();
}

// Extract location name from geocoding data
function extractLocationName(data) {
  if (!data.address) {
    return extractFromDisplayName(data.display_name);
  }
  
  const address = data.address;
  const locationFields = ['city', 'town', 'village', 'county'];
  
  for (const field of locationFields) {
    if (address[field]) {
      const location = address[field];
      const region = address.state || address.region;
      return region ? `${location}, ${region}` : location;
    }
  }
  
  if (address.country) return address.country;
  return extractFromDisplayName(data.display_name);
}

// Get location name from coordinates using reverse geocoding
function getLocationName(latitude, longitude) {
  if (latitude === null || longitude === null) {
    updateLocationDisplay('Unknown location');
    return;
  }

  // Use OpenStreetMap Nominatim API for reverse geocoding (free, no API key needed)
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1`;
  
  fetch(url, {
    headers: {
      'User-Agent': '1330-LST-Website' // Required by Nominatim
    }
  })
    .then(response => response.json())
    .then(data => {
      const locationName = extractLocationName(data);
      updateLocationDisplay(locationName);
    })
    .catch(error => {
      console.error('Error fetching location name:', error);
      updateLocationDisplay('Location unavailable');
    });
}

// Helper function to update element safely
function updateElement(id, updater) {
  const element = document.getElementById(id);
  if (element) {
    updater(element);
  }
}

// Update location display
function updateLocationDisplay(locationName) {
  updateElement('location', (el) => {
    el.textContent = locationName;
  });
}

// Update formula display with user's data
function updateFormulaDisplay(lstHours, hours, minutes, seconds) {
  if (currentGMST === null || currentLST === null || userLongitude === null) {
    // Set placeholder values if data not available
    const gmstElement = document.getElementById('gmstValue');
    const longitudeOperatorElement = document.getElementById('longitudeOperator');
    const longitudeElement = document.getElementById('longitudeValue');
    const intermediateEqualsElement = document.getElementById('intermediateEquals');
    const intermediateElement = document.getElementById('intermediateValue');
    const normalizationElement = document.getElementById('normalizationStep');
    const lstElement = document.getElementById('lstValue');
    const lstTimeElement = document.getElementById('lstTimeValue');
    
    if (gmstElement) gmstElement.textContent = '---.---';
    if (longitudeOperatorElement) longitudeOperatorElement.textContent = '+';
    if (longitudeElement) longitudeElement.textContent = '---.---';
    if (intermediateEqualsElement) intermediateEqualsElement.textContent = '';
    if (intermediateElement) intermediateElement.textContent = '';
    if (normalizationElement) normalizationElement.textContent = '';
    if (lstElement) lstElement.textContent = '---.---';
    if (lstTimeElement) lstTimeElement.textContent = '--:--:--';
    return;
  }

  // Format GMST to 2 decimal places
  const gmstFormatted = currentGMST.toFixed(2);
  
  // Format longitude to 2 decimal places (absolute value, sign handled by operator)
  const longitudeFormatted = Math.abs(userLongitude).toFixed(2);
  
  // Determine operator based on longitude sign
  const longitudeOperator = userLongitude >= 0 ? '+' : '-';
  
  // Calculate intermediate result (before normalization)
  let intermediateResult = currentGMST + userLongitude;
  
  // Format LST to 2 decimal places
  const lstFormatted = currentLST.toFixed(2);
  
  // Format time string
  const timeString = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  // Update elements
  const gmstElement = document.getElementById('gmstValue');
  const longitudeOperatorElement = document.getElementById('longitudeOperator');
  const longitudeElement = document.getElementById('longitudeValue');
  const intermediateEqualsElement = document.getElementById('intermediateEquals');
  const intermediateElement = document.getElementById('intermediateValue');
  const normalizationElement = document.getElementById('normalizationStep');
  const finalEqualsElement = document.getElementById('finalEquals');
  const lstElement = document.getElementById('lstValue');
  const lstTimeElement = document.getElementById('lstTimeValue');

  if (gmstElement) gmstElement.textContent = `${gmstFormatted}°`;
  if (longitudeOperatorElement) longitudeOperatorElement.textContent = longitudeOperator;
  if (longitudeElement) longitudeElement.textContent = `${longitudeFormatted}°`;
  
  // Display intermediate result and normalization step if needed
  if (intermediateElement && normalizationElement && intermediateEqualsElement) {
    if (intermediateResult < 0) {
      // Show negative result and add 360° normalization
      const intermediateFormatted = intermediateResult.toFixed(2);
      intermediateEqualsElement.textContent = ' = ';
      intermediateElement.textContent = `${intermediateFormatted}°`;
      normalizationElement.textContent = ` + 360°`;
    } else if (intermediateResult >= 360) {
      // Show result >= 360 and subtract 360° normalization
      const intermediateFormatted = intermediateResult.toFixed(2);
      intermediateEqualsElement.textContent = ' = ';
      intermediateElement.textContent = `${intermediateFormatted}°`;
      normalizationElement.textContent = ` - 360°`;
    } else {
      // No normalization needed - hide intermediate step entirely
      intermediateEqualsElement.textContent = '';
      intermediateElement.textContent = '';
      normalizationElement.textContent = '';
    }
  }
  
  if (lstElement) lstElement.textContent = `${lstFormatted}°`;
  if (lstTimeElement) lstTimeElement.textContent = timeString;
}

// Calculate next 14 occurrences of target LST
function calculateNext14LST1330(currentLSTHours, currentDate) {
  if (userLongitude === null) return;

  const siderealToSolarRatio = 23.9344696 / 24;
  const siderealDayInSolarHours = 23.9344696;

  const fullDayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const occurrences = [];

  // Calculate time until next 13:30 LST
  let hoursUntilTarget = targetLST - currentLSTHours;
  if (hoursUntilTarget <= 0) {
    hoursUntilTarget += 24; // Next occurrence is tomorrow
  }

  // Convert to solar hours for the first occurrence
  const solarHoursUntilFirst = hoursUntilTarget * siderealToSolarRatio;
  let nextOccurrenceDate = new Date(currentDate.getTime() + solarHoursUntilFirst * 60 * 60 * 1000);

  // Generate 14 consecutive occurrences
  for (let i = 0; i < 14; i++) {
    const dayOfMonth = String(nextOccurrenceDate.getDate()).padStart(2, '0'); // Two digits with leading zero
    const month = monthNames[nextOccurrenceDate.getMonth()];
    const dayOfWeek = fullDayNames[nextOccurrenceDate.getDay()];
    const year = nextOccurrenceDate.getFullYear();

    let hours = nextOccurrenceDate.getHours();
    const minutes = String(nextOccurrenceDate.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    // Pad hours with leading zero for times less than 10 (e.g., 08:30am)
    const hoursString = String(hours).padStart(2, '0');

    const timeString = `${hoursString}:${minutes}${ampm}`;
    occurrences.push(`${timeString} @ ${dayOfMonth} ${month} ${dayOfWeek} ${year}`);

    // For next occurrence, add exactly one sidereal day (23.9344696 solar hours)
    if (i < 13) {
      nextOccurrenceDate = new Date(nextOccurrenceDate.getTime() + siderealDayInSolarHours * 60 * 60 * 1000);
    }
  }

  const listContainer = document.getElementById('nextLSTList');
  if (listContainer) {
    listContainer.innerHTML = occurrences.map((occ, idx) => 
      `<li class="amber">${occ}</li>`
    ).join('');
  }
}

// Manual location input variables
let autocompleteDebounceTimer = null;
let selectedLocationBlocker = null; // {lat, lon, display_name}
let selectedLocationMain = null; // {lat, lon, display_name}
let activeAutocompleteDropdown = null; // Track which dropdown is currently active

// Debounce function for autocomplete
function debounce(func, wait) {
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(autocompleteDebounceTimer);
      func(...args);
    };
    clearTimeout(autocompleteDebounceTimer);
    autocompleteDebounceTimer = setTimeout(later, wait);
  };
}

// Search location autocomplete using geocode.maps.co API
async function searchLocationAutocomplete(query, dropdownId, selectedDisplayId) {
  if (!query || query.trim().length < 2) {
    const dropdown = document.getElementById(dropdownId);
    if (dropdown) {
      dropdown.style.display = 'none';
      dropdown.innerHTML = '';
    }
    return;
  }

  try {
    const url = `https://geocode.maps.co/search?q=${encodeURIComponent(query)}&api_key=${GEOCODE_API_KEY}`;
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error('API request failed');
    }
    
    const data = await response.json();
    const dropdown = document.getElementById(dropdownId);
    
    if (!dropdown) return;
    
    if (!data || data.length === 0) {
      dropdown.style.display = 'none';
      dropdown.innerHTML = '';
      return;
    }
    
    // Display up to 8 suggestions
    const suggestions = data.slice(0, 8);
    dropdown.innerHTML = suggestions.map((item, index) => {
      return `<div class="autocomplete-suggestion" data-index="${index}" data-lat="${item.lat}" data-lon="${item.lon}" data-display-name="${item.display_name || ''}">${item.display_name || 'Unknown location'}</div>`;
    }).join('');
    
    dropdown.style.display = 'block';
    activeAutocompleteDropdown = dropdownId;
    
    // Add click handlers to suggestions
    dropdown.querySelectorAll('.autocomplete-suggestion').forEach(suggestion => {
      suggestion.addEventListener('click', () => {
        const lat = parseFloat(suggestion.getAttribute('data-lat'));
        const lon = parseFloat(suggestion.getAttribute('data-lon'));
        const displayName = suggestion.getAttribute('data-display-name');
        
        if (dropdownId === 'autocompleteDropdownBlocker') {
          selectedLocationBlocker = { lat, lon, display_name: displayName };
          updateSelectedLocationDisplay('selectedLocationBlocker', displayName);
        } else {
          selectedLocationMain = { lat, lon, display_name: displayName };
          updateSelectedLocationDisplay('selectedLocationMain', displayName);
        }
        
        dropdown.style.display = 'none';
        activeAutocompleteDropdown = null;
      });
    });
    
  } catch (error) {
    console.error('Autocomplete search error:', error);
    const dropdown = document.getElementById(dropdownId);
    if (dropdown) {
      dropdown.style.display = 'none';
    }
  }
}

// Update selected location display
function updateSelectedLocationDisplay(displayId, displayName) {
  const display = document.getElementById(displayId);
  if (display) {
    display.textContent = `Selected: ${displayName}`;
    display.style.display = 'block';
  }
}

// Initialize location updates (common pattern for GPS and manual location)
function initializeLocationUpdates(lat, lon, displayName, options = {}) {
  userLatitude = lat;
  userLongitude = lon;
  
  // Update displays
  updateLongitudeDisplay();
  if (options.getLocationName) {
    getLocationName(userLatitude, userLongitude);
  } else {
    updateLocationDisplay(displayName || 'Manual location');
  }
  updateSiderealClock();
  
  // Hide blocker screen
  const blocker = document.getElementById('locationBlocker');
  if (blocker) {
    blocker.classList.remove('active');
  }
  
  // Reset submit button states (only for manual location)
  if (options.resetSubmitButtons) {
    const submitBlocker = document.getElementById('submitLocationBlocker');
    const submitMain = document.getElementById('submitLocationMain');
    if (submitBlocker) {
      submitBlocker.disabled = false;
      submitBlocker.textContent = 'Submit';
    }
    if (submitMain) {
      submitMain.disabled = false;
      submitMain.textContent = 'Submit';
    }
  }
  
  // Hide manual input sections
  hideManualLocationInputs();
  
  // Clear existing interval if one exists
  if (updateInterval) {
    clearInterval(updateInterval);
  }
  
  // Update every second
  updateInterval = setInterval(updateSiderealClock, 1000);
  
  // Reset flag to recalculate next LST times
  nextLSTCalculated = false;
}

// Geocode location and update coordinates
function geocodeLocation(lat, lon, displayName) {
  if (lat === null || lon === null || isNaN(lat) || isNaN(lon)) {
    return false;
  }
  
  console.log('Manual location set:', { lat, lon, displayName });
  
  initializeLocationUpdates(lat, lon, displayName, {
    resetSubmitButtons: true
  });
  
  return true;
}

// Show manual location input sections
function showManualLocationInputs() {
  const blockerInput = document.getElementById('manualLocationInputBlocker');
  const mainInput = document.getElementById('manualLocationInputMain');
  
  if (blockerInput) {
    blockerInput.classList.add('visible');
  }
  if (mainInput) {
    mainInput.classList.add('visible');
  }
}

// Clear location input fields for a given suffix (Blocker or Main)
function clearLocationInput(suffix) {
  const searchInput = document.getElementById(`locationSearch${suffix}`);
  const dropdown = document.getElementById(`autocompleteDropdown${suffix}`);
  const selectedDisplay = document.getElementById(`selectedLocation${suffix}`);
  const errorMsg = document.getElementById(`errorMessage${suffix}`);
  
  if (searchInput) searchInput.value = '';
  if (dropdown) {
    dropdown.style.display = 'none';
    dropdown.innerHTML = '';
  }
  if (selectedDisplay) selectedDisplay.style.display = 'none';
  if (errorMsg) errorMsg.style.display = 'none';
}

// Hide manual location input sections
function hideManualLocationInputs() {
  const blockerInput = document.getElementById('manualLocationInputBlocker');
  const mainInput = document.getElementById('manualLocationInputMain');
  
  if (blockerInput) {
    blockerInput.classList.remove('visible');
    selectedLocationBlocker = null;
    clearLocationInput('Blocker');
  }
  if (mainInput) {
    mainInput.classList.remove('visible');
    selectedLocationMain = null;
    clearLocationInput('Main');
  }
  activeAutocompleteDropdown = null;
}

// Setup keyboard navigation for autocomplete dropdown
function setupKeyboardNavigation(searchInput, dropdownId) {
  searchInput.addEventListener('keydown', (e) => {
    const dropdown = document.getElementById(dropdownId);
    if (!dropdown || dropdown.style.display === 'none') return;
    
    const suggestions = dropdown.querySelectorAll('.autocomplete-suggestion');
    const currentFocused = dropdown.querySelector('.autocomplete-suggestion.highlighted');
    
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentFocused) {
        currentFocused.classList.remove('highlighted');
        const next = currentFocused.nextElementSibling || suggestions[0];
        next.classList.add('highlighted');
      } else if (suggestions[0]) {
        suggestions[0].classList.add('highlighted');
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentFocused) {
        currentFocused.classList.remove('highlighted');
        const prev = currentFocused.previousElementSibling || suggestions[suggestions.length - 1];
        prev.classList.add('highlighted');
      } else if (suggestions[suggestions.length - 1]) {
        suggestions[suggestions.length - 1].classList.add('highlighted');
      }
    } else if (e.key === 'Enter' && currentFocused) {
      e.preventDefault();
      currentFocused.click();
    } else if (e.key === 'Escape') {
      dropdown.style.display = 'none';
      activeAutocompleteDropdown = null;
    }
  });
}

// Handle location submit button click
function handleLocationSubmit(selectedLocation, submitButtonId, errorMsgId) {
  const errorMsg = document.getElementById(errorMsgId);
  const submitButton = document.getElementById(submitButtonId);
  
  if (!selectedLocation) {
    if (errorMsg) {
      errorMsg.textContent = 'Please select a location from the dropdown first.';
      errorMsg.style.display = 'block';
    }
    return;
  }
  
  // Hide error message
  if (errorMsg) errorMsg.style.display = 'none';
  
  // Show loading state
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Loading...';
  }
  
  // Use the selected location
  const success = geocodeLocation(
    selectedLocation.lat,
    selectedLocation.lon,
    selectedLocation.display_name
  );
  
  if (success) {
    // Success - geocodeLocation already handles UI updates
  } else {
    if (errorMsg) {
      errorMsg.textContent = 'Failed to set location. Please try again.';
      errorMsg.style.display = 'block';
    }
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = 'Submit';
    }
  }
}

// Setup location input handlers (unified for blocker and main)
function setupLocationInput(config) {
  const { searchInputId, dropdownId, selectedDisplayId, getSelectedLocation, setSelectedLocation, submitButtonId, errorMsgId } = config;
  
  const searchInput = document.getElementById(searchInputId);
  const submitButton = document.getElementById(submitButtonId);
  
  if (searchInput) {
    const debouncedSearch = debounce((query) => {
      searchLocationAutocomplete(query, dropdownId, selectedDisplayId);
    }, 300);
    
    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.trim();
      debouncedSearch(query);
      
      // Clear selected location if user starts typing again
      if (getSelectedLocation()) {
        setSelectedLocation(null);
        const selectedDisplay = document.getElementById(selectedDisplayId);
        if (selectedDisplay) selectedDisplay.style.display = 'none';
      }
    });
    
    // Setup keyboard navigation
    setupKeyboardNavigation(searchInput, dropdownId);
  }
  
  if (submitButton) {
    submitButton.addEventListener('click', () => {
      handleLocationSubmit(getSelectedLocation(), submitButtonId, errorMsgId);
    });
  }
}

// Update local time every second
setInterval(updateLocalTime, 1000);

// Update local UTC time every second
setInterval(updateLocalUTCTime, 1000);

// Start on page load
window.addEventListener('DOMContentLoaded', () => {
  // Ensure blocker starts hidden
  const blocker = document.getElementById('locationBlocker');
  if (blocker) {
    blocker.classList.remove('active');
  }
  
  updateLocalTime();
  updateLocalUTCTime();
  updateLongitudeDisplay(); // Initialize longitude display
  updateLocationDisplay('location name'); // Initialize location display
  updateFormulaDisplay(0, 0, 0, 0); // Initialize formula display with placeholders
  getUserLocation();
  
  // Add event listener to "get time" button
  const getTimeButton = document.getElementById('getTimeButton');
  if (getTimeButton) {
    getTimeButton.addEventListener('click', () => {
      nextLSTCalculated = false; // Reset flag to recalculate list
      getUserLocation();
    });
  }
  
  // Manual location input event handlers - Blocker
  setupLocationInput({
    searchInputId: 'locationSearchBlocker',
    dropdownId: 'autocompleteDropdownBlocker',
    selectedDisplayId: 'selectedLocationBlocker',
    getSelectedLocation: () => selectedLocationBlocker,
    setSelectedLocation: (value) => { selectedLocationBlocker = value; },
    submitButtonId: 'submitLocationBlocker',
    errorMsgId: 'errorMessageBlocker'
  });
  
  // Manual location input event handlers - Main
  setupLocationInput({
    searchInputId: 'locationSearchMain',
    dropdownId: 'autocompleteDropdownMain',
    selectedDisplayId: 'selectedLocationMain',
    getSelectedLocation: () => selectedLocationMain,
    setSelectedLocation: (value) => { selectedLocationMain = value; },
    submitButtonId: 'submitLocationMain',
    errorMsgId: 'errorMessageMain'
  });
  
  // Click outside to close dropdown
  document.addEventListener('click', (e) => {
    if (activeAutocompleteDropdown) {
      const dropdown = document.getElementById(activeAutocompleteDropdown);
      const searchInput = activeAutocompleteDropdown === 'autocompleteDropdownBlocker' 
        ? document.getElementById('locationSearchBlocker')
        : document.getElementById('locationSearchMain');
      
      if (dropdown && searchInput && 
          !dropdown.contains(e.target) && 
          !searchInput.contains(e.target)) {
        dropdown.style.display = 'none';
        activeAutocompleteDropdown = null;
        
        // Remove highlights
        dropdown.querySelectorAll('.autocomplete-suggestion').forEach(s => {
          s.classList.remove('highlighted');
        });
      }
    }
  });
  
  // Target LST submit button handler
  const submitTargetLST = document.getElementById('submitTargetLST');
  const targetLSTInputField = document.getElementById('targetLSTInputField');
  const targetLSTErrorMessage = document.getElementById('targetLSTErrorMessage');
  
  if (submitTargetLST && targetLSTInputField) {
    submitTargetLST.addEventListener('click', () => {
      const inputValue = targetLSTInputField.value.trim();
      
      // Hide previous error message
      if (targetLSTErrorMessage) {
        targetLSTErrorMessage.style.display = 'none';
      }
      
      // Validate input format (HH:MM)
      if (!/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(inputValue)) {
        if (targetLSTErrorMessage) {
          targetLSTErrorMessage.textContent = 'Please enter a valid time in HH:MM format (00:00 to 23:59).';
          targetLSTErrorMessage.style.display = 'block';
        }
        return;
      }
      
      // Update target LST
      const success = updateTargetLST(inputValue);
      if (!success) {
        if (targetLSTErrorMessage) {
          targetLSTErrorMessage.textContent = 'Invalid time format. Please use HH:MM format.';
          targetLSTErrorMessage.style.display = 'block';
        }
        return;
      }
      
      // Success - updateTargetLST already handles all updates
    });
    
    // Also allow Enter key to submit
    targetLSTInputField.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitTargetLST.click();
      }
    });
  }
  
  // Load target LST from localStorage on page load
  loadTargetLST();
  updateLSTHeading();
});
