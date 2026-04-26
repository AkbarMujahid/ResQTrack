'use server';

/**
 * @fileoverview Server actions to fetch authentic weather and disaster data.
 * Sources: Open-Meteo (Weather), USGS (Earthquakes).
 */

export type LocalAlertsData = {
  weather: {
    temp: number;
    condition: string;
    precipitationProbability: number;
    isRainy: boolean;
    rainSeverity: 'none' | 'light' | 'moderate' | 'heavy';
  };
  disasters: {
    type: string;
    description: string;
    severity: 'info' | 'warning' | 'critical';
  }[];
};

export async function fetchLocalAlertsAction(lat: number, lng: number): Promise<LocalAlertsData> {
  try {
    // 1. Fetch Weather from Open-Meteo (Public API, no key required)
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&hourly=precipitation_probability&forecast_days=1`;
    const weatherRes = await fetch(weatherUrl);
    const weatherData = await weatherRes.json();

    const currentTemp = weatherData.current?.temperature_2m || 0;
    const weatherCode = weatherData.current?.weather_code || 0;
    const hourlyPrecip = weatherData.hourly?.precipitation_probability || [];
    const maxPrecip = Math.max(...hourlyPrecip.slice(0, 12), 0);

    // Map weather codes to professional descriptions
    const conditions: Record<number, string> = {
      0: 'Clear Sky',
      1: 'Mainly Clear',
      2: 'Partly Cloudy',
      3: 'Overcast',
      45: 'Foggy',
      51: 'Light Drizzle',
      61: 'Slight Rain',
      63: 'Moderate Rain',
      65: 'Heavy Rain',
      71: 'Slight Snow',
      80: 'Rain Showers',
      95: 'Thunderstorm',
    };

    const condition = conditions[weatherCode] || 'Clear Sky';
    const isRainy = weatherCode >= 51;
    let rainSeverity: 'none' | 'light' | 'moderate' | 'heavy' = 'none';
    if (isRainy) {
      if (weatherCode >= 65 || weatherCode === 95) rainSeverity = 'heavy';
      else if (weatherCode >= 63) rainSeverity = 'moderate';
      else rainSeverity = 'light';
    }

    // 2. Fetch Earthquakes from USGS (Public API)
    // Looking for mag 3.0+ within 500km in the last 7 days
    const startTime = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const usgsUrl = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lng}&maxradiuskm=500&minmagnitude=3&starttime=${startTime}`;
    const usgsRes = await fetch(usgsUrl);
    const usgsData = await usgsRes.json();

    const disasters: LocalAlertsData['disasters'] = [];

    if (usgsData.features && usgsData.features.length > 0) {
      const latestQuake = usgsData.features[0].properties;
      disasters.push({
        type: 'Seismic Activity',
        description: `M ${latestQuake.mag} earthquake detected ${latestQuake.place}.`,
        severity: latestQuake.mag >= 5 ? 'critical' : 'warning',
      });
    }

    // 3. Add Weather Warning if applicable
    if (weatherCode >= 95) {
      disasters.push({
        type: 'Severe Weather',
        description: 'Severe thunderstorms and heavy rainfall in your immediate area.',
        severity: 'critical',
      });
    } else if (maxPrecip > 70) {
       disasters.push({
        type: 'Precipitation Warning',
        description: `High probability of heavy rainfall (${maxPrecip}%). Potential for localized flooding.`,
        severity: 'warning',
      });
    }

    return {
      weather: {
        temp: currentTemp,
        condition,
        precipitationProbability: maxPrecip,
        isRainy,
        rainSeverity,
      },
      disasters: disasters.length > 0 ? disasters : [{
        type: 'Safety Status',
        description: 'No active disaster warnings in your proximity.',
        severity: 'info'
      }],
    };
  } catch (error) {
    console.error('Failed to fetch local alerts:', error);
    return {
      weather: { temp: 0, condition: 'Data Unavailable', precipitationProbability: 0, isRainy: false, rainSeverity: 'none' },
      disasters: [{ type: 'Network Error', description: 'Could not connect to emergency alert feeds.', severity: 'info' }],
    };
  }
}
