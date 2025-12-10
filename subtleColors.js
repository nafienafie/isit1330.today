(function() {
    'use strict';
    
    // Create a separate canvas for subtle colors that appears behind noisyBg
    const subtleCanvas = document.createElement('canvas');
    const subtleContext = subtleCanvas.getContext('2d');
    subtleCanvas.className = 'subtle-colors-canvas';
    subtleCanvas.style.position = 'fixed';
    subtleCanvas.style.top = '0';
    subtleCanvas.style.left = '0';
    subtleCanvas.style.width = '100%';
    subtleCanvas.style.height = '100%';
    subtleCanvas.style.pointerEvents = 'none';
    subtleCanvas.style.zIndex = '-1'; // Behind noisyBg
    document.body.appendChild(subtleCanvas);

    // Animation control
    let animationId = null; // Track animation frame ID
    let isVisible = false; // Track visibility state

    // Listen for sidereal time updates
    window.addEventListener('siderealTimeUpdate', (event) => {
        const { totalMinutes } = event.detail;
        const targetLST = window.targetLST || 13.5;

        // Show subtleColors when within target LST ± 1 hour window
        const shouldBeVisible = window.LSTWindowUtils && window.LSTWindowUtils.isLSTInWindowMinutes 
            ? window.LSTWindowUtils.isLSTInWindowMinutes(totalMinutes, targetLST)
            : false; // Fallback if utils not loaded yet
        
        if (shouldBeVisible && !isVisible) {
            // Show and start animation
            subtleCanvas.style.display = 'block';
            isVisible = true;
            if (!animationId) {
                draw();
            }
        } else if (!shouldBeVisible && isVisible) {
            // Hide and stop animation
            subtleCanvas.style.display = 'none';
            isVisible = false;
            if (animationId) {
                cancelAnimationFrame(animationId);
                animationId = null;
            }
        }
    });

    const setSize = () => {
        subtleCanvas.width = window.innerWidth;
        subtleCanvas.height = window.innerHeight;
    }

    setSize();
    window.addEventListener('resize', setSize);

    let x = window.innerWidth / 2;
    let x2 = window.innerWidth / 2;
    let y = 0;
    let y2 = 0;
    let offset = .9;
    let yOffset = .5;
    let yRadius = Math.random() * 180;

    const draw = (timeframe) => {
        if (!isVisible) {
            animationId = null;
            return; // Stop animation if not visible
        }
        
        setSize();
        subtleContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
        subtleContext.globalCompositeOperation = "multiply";
        // Full opacity - no fading
        subtleContext.globalAlpha = 1;
        
        subtleContext.beginPath();
        subtleContext.fillStyle = `hsla(165, 43%, 51%, 1)`;
        subtleContext.ellipse(x, -230 + y, window.innerWidth / 2, 380 + x / 100, 0, 0, Math.PI * 2);
        subtleContext.fill();
        
        subtleContext.beginPath();
        subtleContext.fillStyle = `hsla(282, 49%, 43%, 1)`;
        subtleContext.ellipse(x2, -240 + y2, window.innerWidth / 2, 380 + x2 / 100, 0, 0, Math.PI * 2);
        subtleContext.fill();
        
        x += offset;
        x2 -= offset;
        
        y2 += yOffset;
        y += yOffset;
        
        if(x > window.innerWidth * 3 / 4 || x < window.innerWidth / 4) {
            offset *= -1;
        }
        
        if(y2 >= 20 || y2 <= -50) {
            yOffset *= -1;
        }
        
        animationId = requestAnimationFrame(draw);
    }

    // Initially hide canvas and don't start animation until clock loads
    subtleCanvas.style.display = 'none';
})();