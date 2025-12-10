(function() {
    'use strict';
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    document.body.appendChild(canvas);

    // Configuration
    const GRID_SPACING = 10;
    const DOT_RADIUS = 2;
    const NOISE_SCALE = 0.12;
    const TIME_SCALE = 0.25;

    let time = 0;
    let animationId = null; // Track animation frame ID
    let isVisible = false; // Track visibility state

    // Listen for sidereal time updates
    window.addEventListener('siderealTimeUpdate', (event) => {
        const { totalMinutes } = event.detail;
        const targetLST = window.targetLST || 13.5;
        
        // Show noisyBg when outside target LST ± 1 hour window
        const isInWindow = window.LSTWindowUtils && window.LSTWindowUtils.isLSTInWindowMinutes 
            ? window.LSTWindowUtils.isLSTInWindowMinutes(totalMinutes, targetLST)
            : false; // Fallback if utils not loaded yet
        const shouldBeVisible = !isInWindow;
        
        if (shouldBeVisible && !isVisible) {
            // Show and start animation
            canvas.style.display = 'block';
            isVisible = true;
            if (!animationId) {
                animate();
            }
        } else if (!shouldBeVisible && isVisible) {
            // Hide and stop animation
            canvas.style.display = 'none';
            isVisible = false;
            if (animationId) {
                cancelAnimationFrame(animationId);
                animationId = null;
            }
        }
    });

    class PerlinNoise {
        constructor() {
            this.permutation = [];
            for (let i = 0; i < 256; i++) {
                this.permutation[i] = i;
            }
            for (let i = 255; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [this.permutation[i], this.permutation[j]] = [this.permutation[j], this.permutation[i]];
            }
            this.permutation = [...this.permutation, ...this.permutation];
        }

        fade(t) {
            return t * t * t * (t * (t * 6 - 15) + 10);
        }

        lerp(t, a, b) {
            return a + t * (b - a);
        }

        grad(hash, x, y, z) {
            const h = hash & 15;
            const u = h < 8 ? x : y;
            const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
            return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
        }

        noise(x, y, z) {
            const X = Math.floor(x) & 255;
            const Y = Math.floor(y) & 255;
            const Z = Math.floor(z) & 255;

            x -= Math.floor(x);
            y -= Math.floor(y);
            z -= Math.floor(z);

            const u = this.fade(x);
            const v = this.fade(y);
            const w = this.fade(z);

            const A = this.permutation[X] + Y;
            const AA = this.permutation[A] + Z;
            const AB = this.permutation[A + 1] + Z;
            const B = this.permutation[X + 1] + Y;
            const BA = this.permutation[B] + Z;
            const BB = this.permutation[B + 1] + Z;

            return this.lerp(w,
                this.lerp(v,
                    this.lerp(u,
                        this.grad(this.permutation[AA], x, y, z),
                        this.grad(this.permutation[BA], x - 1, y, z)
                    ),
                    this.lerp(u,
                        this.grad(this.permutation[AB], x, y - 1, z),
                        this.grad(this.permutation[BB], x - 1, y - 1, z)
                    )
                ),
                this.lerp(v,
                    this.lerp(u,
                        this.grad(this.permutation[AA + 1], x, y, z - 1),
                        this.grad(this.permutation[BA + 1], x - 1, y, z - 1)
                    ),
                    this.lerp(u,
                        this.grad(this.permutation[AB + 1], x, y - 1, z - 1),
                        this.grad(this.permutation[BB + 1], x - 1, y - 1, z - 1)
                    )
                )
            );
        }
    }

    const perlin = new PerlinNoise();

    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    function lerpColor(color1, color2, factor) {
        return {
            r: Math.round(color1.r + (color2.r - color1.r) * factor),
            g: Math.round(color1.g + (color2.g - color1.g) * factor),
            b: Math.round(color1.b + (color2.b - color1.b) * factor)
        };
    }

    function drawGrid() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const cols = Math.ceil(canvas.width / GRID_SPACING);
        const rows = Math.ceil(canvas.height / GRID_SPACING);

        const amber = { r: 255, g: 191, b: 0 };
        const black = { r: 0, g: 0, b: 0 };

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const x = col * GRID_SPACING + GRID_SPACING / 2;
                const y = row * GRID_SPACING + GRID_SPACING / 2;

                const noiseValue = perlin.noise(
                    x * NOISE_SCALE,
                    y * NOISE_SCALE,
                    time * TIME_SCALE
                );

                const breathFactor = noiseValue * 0.5 + 0.5;
                const color = lerpColor(amber, black, breathFactor);

                ctx.beginPath();
                ctx.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
                // Full opacity - no transparency effects
                ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, 1)`;
                ctx.fill();
            }
        }

        time += 1;
    }

    function animate() {
        if (!isVisible) {
            animationId = null;
            return; // Stop animation if not visible
        }
        drawGrid();
        animationId = requestAnimationFrame(animate);
    }

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Initially hide canvas and don't start animation until clock loads
    canvas.style.display = 'none';

    canvas.style.position = 'fixed';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.zIndex = '-1';
    canvas.style.pointerEvents = 'none';
})();