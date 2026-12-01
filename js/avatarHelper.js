// js/avatarHelper.js

export const TEACHER_AVATAR_PATH = './assets/images/my-head.png';

/**
 * Returns true if the avatar string is an image path or base64 data URL.
 */
export function isImageAvatar(avatarValue) {
    if (!avatarValue || typeof avatarValue !== 'string') return false;
    return (
        avatarValue.startsWith('data:image/') ||
        avatarValue.startsWith('./') ||
        avatarValue.startsWith('/') ||
        avatarValue.startsWith('http://') ||
        avatarValue.startsWith('https://')
    );
}

/**
 * Renders an avatar (either an emoji or an image URL) as safe HTML.
 */
export function renderAvatarHtml(avatarValue, sizePx = 22) {
    const val = (avatarValue || '🏃').trim();
    if (isImageAvatar(val)) {
        return `<img src="${val}" alt="Avatar" style="width:${sizePx}px; height:${sizePx}px; border-radius:50%; object-fit:cover; vertical-align:middle; border:1px solid rgba(255,255,255,0.35); display:inline-block;">`;
    }
    return `<span>${val}</span>`;
}

/**
 * Builds a Firebase-safe key for a student (prefers email, falls back to name).
 */
export function getStudentAvatarKey(userObj, fallbackName = '') {
    const raw = (userObj?.email || fallbackName || 'unknown')
        .trim()
        .toLowerCase();
    return raw.replace(/[.#$\[\]\/@]/g, '_');
}

/**
 * Compresses and center-crops an uploaded File (camera or disk) into a 160x160 WebP data URL.
 */
export function compressAvatarFile(file, size = 160, quality = 0.8) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith('image/')) {
            reject(new Error('Please select a valid image file.'));
            return;
        }

        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.onload = (e) => {
            const img = new Image();
            img.onerror = () => reject(new Error('Invalid image format.'));
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');

                // Center-crop to square
                const minSide = Math.min(img.width, img.height);
                const sx = (img.width - minSide) / 2;
                const sy = (img.height - minSide) / 2;

                ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

                // Export as compact WebP (fallback to JPEG if needed)
                let dataUrl = canvas.toDataURL('image/webp', quality);
                if (!dataUrl.startsWith('data:image/webp')) {
                    dataUrl = canvas.toDataURL('image/jpeg', quality);
                }
                resolve(dataUrl);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}
