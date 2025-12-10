// LST Engine - Calculate Local Sidereal Time windows
// Dependencies: Luxon (global luxon object)

(function() {
  'use strict';

  const { DateTime } = luxon;

  // Constants
  const SIDEREAL_TO_SOLAR_RATIO = 1.00273790935;
  const JULIAN_DATE_EPOCH = 2440587.5;
  const J2000_EPOCH = 2451545.0;
  const MILLISECONDS_PER_DAY = 86400000;

  /**
   * Normalize hours to 0-24 range
   * @param {number} hours - Hours to normalize
   * @returns {number} Normalized hours (0-24)
   */
  function normalizeHours(hours) {
    while (hours < 0) hours += 24;
    while (hours >= 24) hours -= 24;
    return hours;
  }

  /**
   * Calculate Julian Date from JavaScript Date
   */
  function getJulianDate(date) {
    return (date.getTime() / MILLISECONDS_PER_DAY) + JULIAN_DATE_EPOCH;
  }

  /**
   * Calculate GMST (Greenwich Mean Sidereal Time) for a given date at midnight UTC
   * @param {Date} date - JavaScript Date object
   * @returns {number} GMST in hours (0-24)
   */
  function calculateGMSTForDate(date) {
    // Create date at midnight UTC
    const midnightUTC = new Date(Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      0, 0, 0, 0
    ));

    const JD = getJulianDate(midnightUTC);
    const T = (JD - J2000_EPOCH) / 36525;
    
    let GMST = 280.46061837 + 360.98564736629 * (JD - J2000_EPOCH) + 
               T * T * (0.000387933 - T / 38710000);
    
    // Normalize to 0-360 degrees
    GMST = GMST % 360;
    if (GMST < 0) GMST += 360;
    
    // Convert to hours
    return GMST / 15;
  }

  /**
   * Find the local time window when LST is within target LST ± 1 hour
   * @param {Date} date - JavaScript Date object (any time on that day)
   * @param {number} longitude - Longitude in degrees
   * @param {string} timezone - IANA timezone string (e.g., "America/New_York")
   * @param {number} targetLST - Target LST in decimal hours (default: 13.5 for 13:30)
   * @returns {Object} Object with start and end DateTime objects (Luxon)
   */
  function findLSTWindowInLocalTime(date, longitude, timezone, targetLST = null) {
    // Get the date at midnight UTC
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();
    
    // Use provided targetLST or get from global, default to 13.5 (13:30)
    const target = targetLST !== null ? targetLST : (window.targetLST || 13.5);
    
    // Target LST times in hours (± 1 hour window)
    const targetLSTStart = target - 1;
    const targetLSTEnd = target + 1;
    
    // Convert longitude to hours (15 degrees = 1 hour)
    const longitudeHours = longitude / 15;
    
    // For each hour of the day (in UTC), calculate when LST matches target
    // We'll use a binary search approach or iterate through the day
    // LST = GMST + longitudeHours
    // We need to find when LST = targetLST
    // So: GMST = targetLST - longitudeHours
    
    const targetGMSTStart = targetLSTStart - longitudeHours;
    const targetGMSTEnd = targetLSTEnd - longitudeHours;
    
    // Normalize GMST to 0-24 range
    const normalizedGMSTStart = normalizeHours(targetGMSTStart);
    const normalizedGMSTEnd = normalizeHours(targetGMSTEnd);
    
    // Calculate GMST at midnight UTC for this date
    const gmstMidnight = calculateGMSTForDate(date);
    
    // Find UTC time when GMST equals target
    // GMST increases by ~1.00273790935 hours per hour of UTC
    // So: hoursUTC = (targetGMST - gmstMidnight) / SIDEREAL_TO_SOLAR_RATIO
    let hoursFromMidnightStart = (normalizedGMSTStart - gmstMidnight) / SIDEREAL_TO_SOLAR_RATIO;
    let hoursFromMidnightEnd = (normalizedGMSTEnd - gmstMidnight) / SIDEREAL_TO_SOLAR_RATIO;
    
    // Handle wrap-around (if target is before midnight, it's actually next day)
    if (hoursFromMidnightStart < 0) hoursFromMidnightStart += 24;
    if (hoursFromMidnightEnd < 0) hoursFromMidnightEnd += 24;
    
    // Ensure end is after start
    if (hoursFromMidnightEnd < hoursFromMidnightStart) {
      hoursFromMidnightEnd += 24;
    }
    
    // Create UTC DateTime objects
    const startUTC = DateTime.utc(year, month + 1, day, 0, 0, 0)
      .plus({ hours: hoursFromMidnightStart });
    const endUTC = DateTime.utc(year, month + 1, day, 0, 0, 0)
      .plus({ hours: hoursFromMidnightEnd });
    
    // Convert to local timezone
    const startLocal = startUTC.setZone(timezone);
    const endLocal = endUTC.setZone(timezone);
    
    return {
      start: startLocal,
      end: endLocal
    };
  }

  /**
   * Generate events for an entire year
   * @param {number} year - Year (e.g., 2025)
   * @param {Object} location - Location object with lon and timezone
   * @param {number} targetLST - Target LST in decimal hours (default: 13.5 for 13:30)
   * @returns {Array} Array of event objects with start and end DateTime objects
   */
  function generateYearEvents(year, location, targetLST = null) {
    const events = [];
    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
    const daysInYear = isLeapYear ? 366 : 365;
    
    // Use provided targetLST or get from global, default to 13.5 (13:30)
    const target = targetLST !== null ? targetLST : (window.targetLST || 13.5);
    
    for (let day = 1; day <= daysInYear; day++) {
      // Create date for this day (using January 1st + day offset)
      const date = new Date(Date.UTC(year, 0, day));
      
      try {
        const window = findLSTWindowInLocalTime(date, location.lon, location.timezone, target);
        events.push({
          date: date,
          start: window.start,
          end: window.end
        });
      } catch (error) {
        console.error(`Error calculating window for day ${day}:`, error);
        // Skip this day if there's an error
      }
    }
    
    return events;
  }

  // Export functions
  window.LSTEngine = {
    calculateGMSTForDate: calculateGMSTForDate,
    findLSTWindowInLocalTime: findLSTWindowInLocalTime,
    generateYearEvents: generateYearEvents
  };

})();

