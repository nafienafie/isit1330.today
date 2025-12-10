// UI Controller - Coordinate all modules and handle user interactions
// Dependencies: All previous modules

(function() {
  'use strict';

  let selectedYear = null;
  let selectedLocation = null;
  let debounceTimer = null;
  let useCurrentLocationActive = false;

  /**
   * Get timezone with fallback to estimation
   * @param {number} lat - Latitude
   * @param {number} lon - Longitude
   * @returns {Promise<Object>} Promise resolving to timezone object with timeZone field
   */
  async function getTimezoneWithFallback(lat, lon) {
    let timezoneData;
    try {
      timezoneData = await LocationManager.getTimezoneFromCoords(lat, lon);
    } catch (error) {
      console.warn('Timezone API failed, using estimation:', error);
      // Use estimation as fallback
      const estimatedTimezone = LocationManager.estimateTimezoneFromLongitude(lon);
      timezoneData = { timeZone: estimatedTimezone };
      console.log('Using estimated timezone:', estimatedTimezone);
    }
    
    if (!timezoneData || !timezoneData.timeZone) {
      // Last resort: estimate from longitude
      const estimatedTimezone = LocationManager.estimateTimezoneFromLongitude(lon);
      timezoneData = { timeZone: estimatedTimezone };
      console.log('Using estimated timezone as last resort:', estimatedTimezone);
    }
    
    return timezoneData;
  }

  /**
   * Setup current location with coordinates
   * @param {number} lat - Latitude
   * @param {number} lon - Longitude
   * @param {HTMLElement} useCurrentBtn - Button element
   * @param {HTMLElement} locationSearch - Search input element
   */
  async function setupCurrentLocationWithCoords(lat, lon, useCurrentBtn, locationSearch) {
    if (useCurrentBtn) {
      useCurrentBtn.disabled = true;
      useCurrentBtn.textContent = 'Getting timezone...';
    }

    try {
      const timezoneData = await getTimezoneWithFallback(lat, lon);

      selectedLocation = {
        name: 'Current Location',
        country: '',
        lat: lat,
        lon: lon,
        timezone: timezoneData.timeZone
      };

      LocationManager.selectLocation(selectedLocation);

      if (locationSearch) {
        locationSearch.value = 'Current Location';
      }

      toggleUseCurrentLocation(true);
    } catch (error) {
      console.error('Error setting up current location:', error);
      alert('Unable to set up current location. Please select a location manually.');
      throw error;
    } finally {
      if (useCurrentBtn) {
        useCurrentBtn.disabled = false;
      }
    }
  }

  /**
   * Initialize the UI controller
   */
  function init() {
    populateYearDropdown();
    setupEventListeners();
    
    // Always enable the button - it will handle getting location when clicked
    const useCurrentBtn = document.getElementById('use-current-location');
    if (useCurrentBtn) {
      useCurrentBtn.disabled = false;
      useCurrentBtn.textContent = 'Use Current Location';
    }
  }

  /**
   * Populate year dropdown with current year through +5 years
   */
  function populateYearDropdown() {
    const yearSelect = document.getElementById('year-select');
    if (!yearSelect) {
      console.error('Year select element not found');
      return;
    }

    const currentYear = new Date().getFullYear();
    yearSelect.innerHTML = ''; // Clear existing options

    // Add year options (current year through +5)
    for (let i = 0; i <= 5; i++) {
      const option = document.createElement('option');
      option.value = currentYear + i;
      option.textContent = currentYear + i;
      if (i === 0) {
        option.selected = true; // Select current year by default
      }
      yearSelect.appendChild(option);
    }

    // Set selected year to current year
    selectedYear = currentYear;
  }

  /**
   * Set up all event listeners
   */
  function setupEventListeners() {
    // Year select
    const yearSelect = document.getElementById('year-select');
    if (yearSelect) {
      yearSelect.addEventListener('change', handleYearChange);
    }

    // Location search input
    const locationSearch = document.getElementById('location-search');
    if (locationSearch) {
      locationSearch.addEventListener('input', handleLocationSearch);
      locationSearch.addEventListener('blur', () => {
        // Hide results after a short delay to allow clicks
        setTimeout(() => {
          const resultsDiv = document.getElementById('location-results');
          if (resultsDiv) {
            resultsDiv.style.display = 'none';
          }
        }, 200);
      });
    }

    // Use current location button
    const useCurrentBtn = document.getElementById('use-current-location');
    if (useCurrentBtn) {
      useCurrentBtn.addEventListener('click', handleUseCurrentLocation);
    }

    // Generate calendar button
    const generateBtn = document.getElementById('generate-calendar');
    if (generateBtn) {
      generateBtn.addEventListener('click', handleGenerateCalendar);
    }

    // Listen for target LST updates and regenerate calendar if it's displayed
    window.addEventListener('targetLSTUpdated', () => {
      const calendarDisplay = document.getElementById('calendar-display');
      // Only regenerate if calendar is currently displayed and we have required data
      if (calendarDisplay && 
          calendarDisplay.style.display === 'block' && 
          selectedYear && 
          selectedLocation && 
          selectedLocation.timezone && 
          selectedLocation.lon) {
        // Automatically regenerate calendar with new target LST
        handleGenerateCalendar();
      }
    });
  }

  /**
   * Handle year selection change
   */
  function handleYearChange(e) {
    selectedYear = parseInt(e.target.value);
    checkEnableGenerate();
  }

  /**
   * Handle location search input (with debounce)
   */
  function handleLocationSearch(e) {
    clearTimeout(debounceTimer);
    const query = e.target.value.trim();

    if (query.length === 0) {
      const resultsDiv = document.getElementById('location-results');
      if (resultsDiv) {
        resultsDiv.style.display = 'none';
      }
      return;
    }

    debounceTimer = setTimeout(() => {
      const results = LocationManager.searchCities(query);
      displayLocationResults(results);
    }, 300);
  }

  /**
   * Display location search results
   */
  function displayLocationResults(results) {
    const resultsDiv = document.getElementById('location-results');
    if (!resultsDiv) return;

    resultsDiv.innerHTML = '';

    if (results.length === 0) {
      resultsDiv.style.display = 'none';
      return;
    }

    results.forEach(city => {
      const div = document.createElement('div');
      div.className = 'location-result-item';
      div.textContent = `${city.name}, ${city.country}`;
      div.addEventListener('click', () => handleLocationSelect(city));
      resultsDiv.appendChild(div);
    });

    resultsDiv.style.display = 'block';
  }

  /**
   * Handle location selection from search results
   */
  function handleLocationSelect(city) {
    // Clear "use current location" toggle if manually selecting a city
    if (useCurrentLocationActive) {
      toggleUseCurrentLocation(false);
    }
    
    // Verify city has all required fields
    if (!city || !city.timezone) {
      console.error('City missing timezone:', city);
      alert('Selected city is missing timezone information. Please try another city.');
      return;
    }
    
    selectedLocation = {
      name: city.name,
      country: city.country,
      lat: city.lat,
      lon: city.lon,
      timezone: city.timezone
    };
    
    try {
      LocationManager.selectLocation(selectedLocation);
    } catch (error) {
      console.error('Error selecting location:', error);
      alert('Error selecting location: ' + error.message);
      return;
    }

    const locationSearch = document.getElementById('location-search');
    if (locationSearch) {
      locationSearch.value = `${city.name}, ${city.country}`;
    }

    const resultsDiv = document.getElementById('location-results');
    if (resultsDiv) {
      resultsDiv.style.display = 'none';
    }

    checkEnableGenerate();
  }

  /**
   * Toggle "Use Current Location" button state
   */
  function toggleUseCurrentLocation(active) {
    const useCurrentBtn = document.getElementById('use-current-location');
    if (!useCurrentBtn) return;
    
    useCurrentLocationActive = active;
    
    if (active) {
      useCurrentBtn.classList.add('active');
      useCurrentBtn.textContent = 'Using Current Location';
    } else {
      useCurrentBtn.classList.remove('active');
      useCurrentBtn.textContent = 'Use Current Location';
      selectedLocation = null;
      const locationSearch = document.getElementById('location-search');
      if (locationSearch) {
        locationSearch.value = '';
      }
    }
    
    checkEnableGenerate();
  }

  /**
   * Handle "Use Current Location" button click (toggle)
   */
  async function handleUseCurrentLocation() {
    const useCurrentBtn = document.getElementById('use-current-location');
    const locationSearch = document.getElementById('location-search');
    
    // If already active, toggle off
    if (useCurrentLocationActive) {
      toggleUseCurrentLocation(false);
      return;
    }
    
    // Check if location data already exists from the main page
    if (typeof userLongitude !== 'undefined' && userLongitude !== null && 
        typeof userLatitude !== 'undefined' && userLatitude !== null) {
      // Use existing location data
      try {
        await setupCurrentLocationWithCoords(userLatitude, userLongitude, useCurrentBtn, locationSearch);
      } catch (error) {
        // Error already handled in setupCurrentLocationWithCoords
      }
    } else {
      // Need to get location first
      if (useCurrentBtn) {
        useCurrentBtn.disabled = true;
        useCurrentBtn.textContent = 'Getting location...';
      }

      try {
        const coords = await LocationManager.getCurrentLocation();
        await setupCurrentLocationWithCoords(coords.lat, coords.lon, useCurrentBtn, locationSearch);
      } catch (error) {
        console.error('Error getting current location:', error);
        alert('Unable to get current location. Please select a location manually.');
        if (useCurrentBtn) {
          useCurrentBtn.disabled = false;
        }
      }
    }
  }

  /**
   * Check if generate button should be enabled
   */
  function checkEnableGenerate() {
    const generateBtn = document.getElementById('generate-calendar');
    if (generateBtn) {
      generateBtn.disabled = !(selectedYear && selectedLocation);
    }
  }

  /**
   * Handle calendar generation and display
   */
  async function handleGenerateCalendar() {
    if (!selectedYear || !selectedLocation) {
      alert('Please select a year and location');
      return;
    }
    
    // Verify location has timezone
    if (!selectedLocation.timezone) {
      alert('Location is missing timezone information. Please reselect your location.');
      console.error('Selected location missing timezone:', selectedLocation);
      return;
    }

    const yearSelect = document.getElementById('year-select');
    const locationSearch = document.getElementById('location-search');
    const useCurrentBtn = document.getElementById('use-current-location');
    const generateBtn = document.getElementById('generate-calendar');
    const calendarDisplay = document.getElementById('calendar-display');
    const calendarTitle = document.getElementById('calendar-title');
    const calendarSubtitle = document.getElementById('calendar-subtitle');
    const calendarGrid = document.getElementById('calendar-grid');

    // Disable inputs
    if (yearSelect) yearSelect.disabled = true;
    if (locationSearch) locationSearch.disabled = true;
    if (useCurrentBtn) useCurrentBtn.disabled = true;
    if (generateBtn) {
      generateBtn.disabled = true;
      generateBtn.textContent = 'Generating...';
    }

    try {
      // Validate inputs
      if (!selectedYear) {
        throw new Error('Year is not selected');
      }
      
      if (!selectedLocation) {
        throw new Error('Location is not selected');
      }
      
      if (!selectedLocation.timezone) {
        throw new Error('Location timezone is missing. Location: ' + JSON.stringify(selectedLocation));
      }
      
      if (!selectedLocation.lon) {
        throw new Error('Location longitude is missing. Location: ' + JSON.stringify(selectedLocation));
      }
      
      console.log('Building calendar for:', {
        year: selectedYear,
        location: selectedLocation.name,
        timezone: selectedLocation.timezone,
        longitude: selectedLocation.lon
      });
      
      // Build calendar HTML
      let calendarHTML;
      try {
        calendarHTML = CalendarBuilder.buildCalendarHTML(
          selectedYear,
          selectedLocation
        );
      } catch (buildError) {
        console.error('Error building calendar:', buildError);
        throw new Error('Failed to build calendar: ' + buildError.message);
      }
      
      if (!calendarHTML || calendarHTML.trim().length === 0) {
        throw new Error('No calendar HTML was generated.');
      }
      
      console.log('Calendar HTML generated successfully');
      
      // Update display elements
      if (calendarTitle) {
        calendarTitle.textContent = `Remote Viewing Windows for ${selectedYear}`;
      }
      
      if (calendarSubtitle) {
        const locationText = selectedLocation.name + 
          (selectedLocation.country ? ', ' + selectedLocation.country : '');
        calendarSubtitle.textContent = locationText;
      }
      
      if (calendarGrid) {
        calendarGrid.innerHTML = calendarHTML;
      }
      
      // Show calendar display
      if (calendarDisplay) {
        calendarDisplay.style.display = 'block';
        
        // Add class to parent accordion to allow full expansion
        const calendarGenerator = document.getElementById('calendar-generator');
        if (calendarGenerator) {
          const parentAccordion = calendarGenerator.closest('.accordion');
          if (parentAccordion) {
            parentAccordion.classList.add('calendar-accordion');
          }
        }
        
        // Scroll to calendar smoothly
        setTimeout(() => {
          calendarDisplay.scrollIntoView({ 
            behavior: 'smooth',
            block: 'start'
          });
        }, 100);
      }

    } catch (error) {
      console.error('Error generating calendar:', error);
      alert('Error generating calendar. Please try again.\n\n' + error.message);
    } finally {
      // Re-enable inputs
      if (yearSelect) yearSelect.disabled = false;
      if (locationSearch) locationSearch.disabled = false;
      if (useCurrentBtn) useCurrentBtn.disabled = false;
      if (generateBtn) {
        generateBtn.disabled = false;
        generateBtn.textContent = 'Show Calendar';
        checkEnableGenerate();
      }
    }
  }

  // Initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Export for external access if needed
  window.UIController = {
    init: init
  };

})();

