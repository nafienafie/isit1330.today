// Calendar Builder - Generate HTML calendar grid for display
// Dependencies: LSTEngine (from lst-engine.js), Luxon (for date formatting)

(function() {
  'use strict';

  // Dependencies: LSTEngine, luxon
  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  /**
   * Format time window for display
   * @param {Object} start - Luxon DateTime object
   * @param {Object} end - Luxon DateTime object
   * @returns {string} Formatted time string like "3:15 PM - 5:15 PM"
   */
  function formatTimeWindow(start, end) {
    if (!start || !end) return '--:--';
    
    try {
      const startTime = start.toFormat('h:mm a');
      const endTime = end.toFormat('h:mm a');
      
      // Handle midnight crossover
      if (end.day !== start.day) {
        return `${startTime} - ${endTime} (next day)`;
      }
      
      return `${startTime} - ${endTime}`;
    } catch (error) {
      console.error('Error formatting time window:', error);
      return '--:--';
    }
  }

  /**
   * Build HTML for a single month's calendar grid
   * @param {Array} monthData - Array of day objects for one month
   * @param {number} monthIndex - Month index (0-11)
   * @param {number} year - Year
   * @returns {string} HTML string for one month's calendar
   */
  function buildMonthHTML(monthData, monthIndex, year) {
    const monthName = MONTH_NAMES[monthIndex];
    
    // Find first day of month
    const firstDay = new Date(year, monthIndex, 1);
    const firstDayOfWeek = firstDay.getDay();
    
    // Get number of days in month
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    
    let html = `<div class="calendar-month">`;
    html += `<h4>${monthName} ${year}</h4>`;
    html += `<div class="calendar-grid">`;
    
    // Day headers
    DAY_NAMES.forEach(day => {
      html += `<div class="day-header">${day}</div>`;
    });
    
    // Empty cells before first day of month
    for (let i = 0; i < firstDayOfWeek; i++) {
      html += `<div class="day-cell empty"></div>`;
    }
    
    // Day cells - create array of all days in month
    const daysArray = [];
    for (let day = 1; day <= daysInMonth; day++) {
      // Create date for display (local time)
      const date = new Date(year, monthIndex, day);
      
      // Find matching day data by comparing UTC year, month, and day
      const dayData = monthData.find(d => {
        const dDate = d.date;
        const dYear = dDate.getUTCFullYear();
        const dMonth = dDate.getUTCMonth();
        const dDay = dDate.getUTCDate();
        
        // Compare with the day we're looking for
        return dYear === year && dMonth === monthIndex && dDay === day;
      });
      
      daysArray.push({ date, dayData });
    }
    
    // Render day cells
    daysArray.forEach(({ date, dayData }) => {
      const dayNum = date.getDate();
      
      html += `<div class="day-cell">`;
      html += `<div class="date-number">${dayNum}</div>`;
      
      if (dayData && dayData.start && dayData.end) {
        const timeWindow = formatTimeWindow(dayData.start, dayData.end);
        html += `<div class="time-window">${timeWindow}</div>`;
      } else {
        html += `<div class="time-window">--:--</div>`;
      }
      
      html += `</div>`;
    });
    
    html += `</div></div>`;
    return html;
  }

  /**
   * Build complete HTML calendar for a full year
   * @param {number} year - Year (e.g., 2025)
   * @param {Object} location - Location object with lon and timezone
   * @returns {string} HTML string containing full year calendar
   */
  function buildCalendarHTML(year, location) {
    console.log('Building calendar for', year, location.name);
    
    if (!year || !location || !location.lon || !location.timezone) {
      throw new Error('Invalid parameters: year and location with lon and timezone required');
    }
    
    // Get current date to determine which months to show
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-11
    
    // Determine starting month based on current date
    let startMonth = 0; // Default: start from January
    
    if (year === currentYear) {
      // If generating for current year, start from current month
      startMonth = currentMonth;
    } else if (year < currentYear) {
      // If generating for past year, don't generate anything
      throw new Error('Cannot generate calendar for past years. Please select the current year or a future year.');
    }
    // If year > currentYear, startMonth remains 0 (show all months)
    
    // Generate all year data using LSTEngine
    // Use targetLST from global if available, otherwise default to 13.5 (13:30)
    const targetLST = window.targetLST || 13.5;
    const yearData = LSTEngine.generateYearEvents(year, location, targetLST);
    
    if (!yearData || yearData.length === 0) {
      throw new Error('No year data generated');
    }
    
    // Group by month
    const monthsData = {};
    for (let i = 0; i < 12; i++) {
      monthsData[i] = [];
    }
    
    yearData.forEach(dayData => {
      const date = dayData.date;
      const month = date.getUTCMonth();
      
      if (monthsData[month]) {
        monthsData[month].push(dayData);
      }
    });
    
    // Build HTML for each month starting from startMonth
    let html = '';
    for (let i = startMonth; i < 12; i++) {
      html += buildMonthHTML(monthsData[i] || [], i, year);
    }
    
    return html;
  }

  // Export functions
  window.CalendarBuilder = {
    buildCalendarHTML: buildCalendarHTML,
    formatTimeWindow: formatTimeWindow
  };

})();
