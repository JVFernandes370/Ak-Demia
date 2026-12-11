import React from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin } from 'lucide-react';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

interface RodizioMapPreviewProps {
  latitude: number;
  longitude: number;
  locationName: string;
  address: string;
  heightClassName?: string;
}

export const RodizioMapPreview: React.FC<RodizioMapPreviewProps> = ({
  latitude,
  longitude,
  locationName,
  address,
  heightClassName = 'h-[220px]',
}) => {
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${latitude},${longitude}`,
  )}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-100 dark:bg-[#1B1F29]">
      {MAPS_API_KEY ? (
        <div className={`w-full ${heightClassName}`}>
          <APIProvider apiKey={MAPS_API_KEY} language="pt-BR" region="BR">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              defaultCenter={{ lat: latitude, lng: longitude }}
              center={{ lat: latitude, lng: longitude }}
              defaultZoom={16}
              gestureHandling="cooperative"
              streetViewControl={false}
              mapTypeControl={false}
              className="h-full w-full"
            >
              <AdvancedMarker
                position={{ lat: latitude, lng: longitude }}
                title={locationName}
              >
                <Pin
                  background="#D94618"
                  borderColor="#7C2D12"
                  glyphColor="#FFFFFF"
                />
              </AdvancedMarker>
            </GoogleMap>
          </APIProvider>
        </div>
      ) : (
        <div className={`flex items-center justify-center p-4 text-xs text-zinc-500 dark:text-zinc-400 ${heightClassName}`}>
          Mapa indisponível sem chave configurada.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#14171E] px-3.5 py-2.5">
        <div className="flex min-w-0 items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D94618]" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#111317] dark:text-zinc-100">
              {locationName}
            </p>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{address}</p>
          </div>
        </div>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-2.5 py-1.5 text-xs font-semibold text-[#111317] dark:text-zinc-100 transition hover:border-[#D94618]/50"
        >
          Abrir rota
          <ExternalLink className="h-3.5 w-3.5 text-[#D94618]" />
        </a>
      </div>
    </div>
  );
};
