function deviceSummary() {
    const agent = navigator.userAgent;
    const browser = /Edg\//.test(agent)
        ? 'Microsoft Edge'
        : /Chrome\//.test(agent)
          ? 'Google Chrome'
          : /Firefox\//.test(agent)
            ? 'Firefox'
            : /Safari\//.test(agent)
              ? 'Safari'
              : 'Browser tidak dikenali';
    const operatingSystem = /Windows NT/.test(agent)
        ? 'Windows'
        : /Android/.test(agent)
          ? 'Android'
          : /iPhone|iPad|iPod/.test(agent)
            ? 'iOS'
            : /Mac OS X/.test(agent)
              ? 'macOS'
              : /Linux/.test(agent)
                ? 'Linux'
                : 'Sistem operasi tidak dikenali';

    return `${browser} · ${operatingSystem} · ${/Mobi|Android|iPhone|iPad/i.test(agent) ? 'Mobile' : 'Desktop'}`;
}

export function collectLoginActivity() {
    const activity = { device: deviceSummary(), location_status: 'unavailable' };

    if (!navigator.geolocation) return Promise.resolve(activity);

    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (position) =>
                resolve({
                    ...activity,
                    location_status: 'granted',
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude,
                    accuracy_meters: position.coords.accuracy,
                }),
            (error) =>
                resolve({
                    ...activity,
                    location_status:
                        error.code === error.PERMISSION_DENIED
                            ? 'denied'
                            : 'unavailable',
                }),
            { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
        );
    });
}
