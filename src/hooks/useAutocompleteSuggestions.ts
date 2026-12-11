/// <reference types="google.maps" />
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';

export interface PlaceSuggestionItem {
  placeId: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
  placePrediction: google.maps.places.PlacePrediction;
}

export function useAutocompleteSuggestions(
  inputText: string,
  origin?: { lat: number; lng: number } | null,
) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const originLat = origin?.lat;
  const originLng = origin?.lng;

  useEffect(() => {
    const query = inputText.trim();
    if (!placesLib || query.length < 3) {
      setSuggestions([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const request: google.maps.places.AutocompleteRequest = {
          input: query,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['br'],
          language: 'pt-BR',
        };
        if (originLat !== undefined && originLng !== undefined) {
          request.origin = { lat: originLat, lng: originLng };
        }

        const { suggestions: rawSuggestions } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);

        if (cancelled) return;

        const mapped: PlaceSuggestionItem[] = [];
        for (const item of rawSuggestions) {
          const pred = item.placePrediction;
          if (!pred) continue;
          mapped.push({
            placeId: pred.placeId || '',
            mainText: pred.mainText?.text || pred.text?.text || '',
            secondaryText: pred.secondaryText?.text || '',
            fullText: pred.text?.text || '',
            placePrediction: pred,
          });
        }
        setSuggestions(mapped);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (/quota|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|429/i.test(msg)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSuggestions([]);
        setError('Não foi possível buscar sugestões agora. Você também pode tocar diretamente no mapa.');
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, inputText, originLat, originLng]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
  }, []);

  return { suggestions, isLoading, error, resetSession };
}
