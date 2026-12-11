import React, { useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import { CheckCircle2, Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { SelectedLocation } from '../types/gym';
import { PlaceSuggestionItem, useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';

const DEFAULT_CENTER = { lat: -23.55052, lng: -46.633308 }; // São Paulo, BR
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

interface RodizioLocationPickerProps {
  value: SelectedLocation | null;
  onChange: (location: SelectedLocation) => void;
}

interface InnerPickerProps {
  value: SelectedLocation | null;
  onChange: (location: SelectedLocation) => void;
}

const InnerLocationPicker: React.FC<InnerPickerProps> = ({ value, onChange }) => {
  const map = useMap();
  const [searchInput, setSearchInput] = useState(value?.locationName || '');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [pickingPlace, setPickingPlace] = useState(false);
  const [locatingMe, setLocatingMe] = useState(false);
  const [userOrigin, setUserOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [manualName, setManualName] = useState(value?.locationName || '');
  const [manualAddress, setManualAddress] = useState(value?.address || '');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { suggestions, isLoading, error, resetSession } = useAutocompleteSuggestions(
    dropdownOpen ? searchInput : '',
    userOrigin,
  );

  useEffect(() => {
    if (value && map) {
      map.panTo({ lat: value.latitude, lng: value.longitude });
      if ((map.getZoom() ?? 12) < 15) {
        map.setZoom(16);
      }
    }
  }, [map, value]);

  const handleSelectSuggestion = useCallback(
    async (item: PlaceSuggestionItem) => {
      setPickingPlace(true);
      setDropdownOpen(false);
      setFeedback(null);
      try {
        const place = item.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });
        const loc = place.location;
        if (!loc) {
          setFeedback('Não foi possível obter as coordenadas deste local. Tente outro endereço.');
          return;
        }
        const lat = loc.lat();
        const lng = loc.lng();
        const name = (place.displayName || item.mainText || 'Local de treino').slice(0, 120);
        const addr = (place.formattedAddress || item.fullText || name).slice(0, 240);

        const next: SelectedLocation = {
          locationName: name,
          address: addr,
          placeId: place.id || item.placeId || '',
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
        };

        setSearchInput(name);
        setManualName(name);
        setManualAddress(addr);
        onChange(next);
        resetSession();
        map?.panTo({ lat: next.latitude, lng: next.longitude });
        map?.setZoom(16);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/quota|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|429/i.test(msg)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setFeedback('Erro ao carregar detalhes do local. Tente novamente ou marque direto no mapa.');
      } finally {
        setPickingPlace(false);
      }
    },
    [map, onChange, resetSession],
  );

  const handleMapClick = useCallback(
    (e: MapMouseEvent) => {
      const latLng = e.detail.latLng;
      if (!latLng) return;
      const lat = Number(latLng.lat.toFixed(6));
      const lng = Number(latLng.lng.toFixed(6));
      const name = manualName.trim() || 'Local selecionado no mapa';
      const addr =
        manualAddress.trim() ||
        `Ponto no mapa (${lat.toFixed(5)}, ${lng.toFixed(5)})`;

      onChange({
        locationName: name.slice(0, 120),
        address: addr.slice(0, 240),
        placeId: '',
        latitude: lat,
        longitude: lng,
      });
      setDropdownOpen(false);
      setFeedback('Ponto marcado no mapa! Ajuste o nome ou endereço do local abaixo se desejar.');
    },
    [manualAddress, manualName, onChange],
  );

  const handleCenterOnMe = () => {
    if (!navigator.geolocation) {
      setFeedback('Geolocalização não disponível neste navegador.');
      return;
    }
    setLocatingMe(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setUserOrigin({ lat, lng });
        map?.panTo({ lat, lng });
        map?.setZoom(15);
        setLocatingMe(false);
      },
      () => {
        setFeedback('Permissão de localização não concedida. Pesquise a academia pelo nome.');
        setLocatingMe(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="space-y-3">
      {/* Search bar */}
      <div className="relative">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchInput}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Buscar academia, parque ou endereço..."
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] py-3 pl-10 pr-9 text-sm text-[#111317] dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-[#D94618] focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDropdownOpen(false);
                  resetSession();
                }}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleCenterOnMe}
            disabled={locatingMe}
            title="Centralizar perto de mim"
            className="flex h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#1B1F29] px-3 text-xs font-semibold text-[#111317] dark:text-zinc-100 transition hover:border-[#D94618]/60 disabled:opacity-60 cursor-pointer"
          >
            {locatingMe ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#D94618]" />
            ) : (
              <Crosshair className="h-4 w-4 text-[#D94618]" />
            )}
            <span className="hidden sm:inline">Perto de mim</span>
          </button>
        </div>

        {/* Autocomplete results dropdown */}
        {dropdownOpen && (isLoading || suggestions.length > 0 || error) && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#14171E] shadow-xl">
            {isLoading && (
              <div className="flex items-center gap-2 px-3.5 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94618]" />
                Buscando academias e endereços...
              </div>
            )}
            {!isLoading && error && (
              <p className="px-3.5 py-3 text-xs text-amber-600 dark:text-amber-400">{error}</p>
            )}
            {!isLoading &&
              suggestions.map((item) => (
                <button
                  key={item.placeId || item.fullText}
                  type="button"
                  onClick={() => handleSelectSuggestion(item)}
                  className="flex w-full items-start gap-2.5 border-b border-zinc-100 dark:border-zinc-800 px-3.5 py-2.5 text-left transition last:border-b-0 hover:bg-zinc-50 dark:hover:bg-[#1B1F29] cursor-pointer"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D94618]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#111317] dark:text-zinc-100">
                      {item.mainText}
                    </p>
                    {item.secondaryText && (
                      <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {item.secondaryText}
                      </p>
                    )}
                  </div>
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Interactive Google Map */}
      <div className="relative h-[280px] w-full overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#1B1F29] sm:h-[320px]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={
            value ? { lat: value.latitude, lng: value.longitude } : DEFAULT_CENTER
          }
          defaultZoom={value ? 16 : 12}
          gestureHandling="greedy"
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          onClick={handleMapClick}
          className="h-full w-full"
        >
          {value && (
            <AdvancedMarker
              position={{ lat: value.latitude, lng: value.longitude }}
              title={value.locationName}
            >
              <Pin
                background="#D94618"
                borderColor="#7C2D12"
                glyphColor="#FFFFFF"
              />
            </AdvancedMarker>
          )}
        </GoogleMap>

        {pickingPlace && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/30 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-xl bg-white dark:bg-[#14171E] px-4 py-2.5 text-xs font-semibold text-[#111317] dark:text-zinc-100 shadow-lg">
              <Loader2 className="h-4 w-4 animate-spin text-[#D94618]" />
              Carregando localização...
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
        Pesquise sua academia acima ou toque diretamente no mapa para posicionar o pino do encontro (raio de check-in: 100 m).
      </p>

      {feedback && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {feedback}
        </p>
      )}

      {/* Selected location confirmation card */}
      {value && (
        <div className="rounded-2xl border border-[#0D9488]/35 bg-[#0D9488]/10 p-3.5">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                Local selecionado
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Nome do local
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={value.locationName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setManualName(nextName);
                      onChange({ ...value, locationName: nextName });
                    }}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#14171E] px-2.5 py-1.5 text-xs font-semibold text-[#111317] dark:text-zinc-100 focus:border-[#D94618] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Endereço exibido
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={value.address}
                    onChange={(e) => {
                      const nextAddr = e.target.value;
                      setManualAddress(nextAddr);
                      onChange({ ...value, address: nextAddr });
                    }}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#14171E] px-2.5 py-1.5 text-xs text-[#111317] dark:text-zinc-100 focus:border-[#D94618] focus:outline-none"
                  />
                </div>
              </div>
              <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                GPS: {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const RodizioLocationPicker: React.FC<RodizioLocationPickerProps> = ({
  value,
  onChange,
}) => {
  if (!MAPS_API_KEY) {
    return (
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-300">
        A chave do Google Maps (VITE_GOOGLE_MAPS_API_KEY) não está configurada neste ambiente.
      </div>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="pt-BR" region="BR">
      <InnerLocationPicker value={value} onChange={onChange} />
    </APIProvider>
  );
};
