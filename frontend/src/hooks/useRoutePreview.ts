import {
  useEffect,
  useRef,
  useState,
} from 'react';

import { getRoadRoute } from '../services/location.service';

import type {
  Coordinates,
  RoadRoute,
} from '../types/location.types';

import {
  coordinatesEqual,
  routeToMapCoordinates,
} from '../utils/geo.utils';

interface PreviewState {
  route: RoadRoute | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: PreviewState = {
  route: null,
  isLoading: false,
  error: null,
};

export function useRoutePreview(
  origin: Coordinates | null,
  destination: Coordinates | null,
  token: string | null,
) {
  const locationKey = JSON.stringify([
    origin?.latitude,
    origin?.longitude,
    destination?.latitude,
    destination?.longitude,
  ]);

  const [previousLocationKey, setPreviousLocationKey] =
    useState(locationKey);

  const [previousToken, setPreviousToken] =
    useState(token);

  const [state, setState] =
    useState<PreviewState>(initialState);

  const requestRef =
    useRef<AbortController | null>(null);

  const locationsChanged =
    previousLocationKey !== locationKey ||
    previousToken !== token;

  // Reset state before rendering changed locations.
  if (locationsChanged) {
    setPreviousLocationKey(locationKey);
    setPreviousToken(token);
    setState(initialState);
  }

  const canPreview = Boolean(
    origin &&
    destination &&
    token &&
    !coordinatesEqual(origin, destination),
  );

  // Cancel requests when locations or token change,
  // and when the component unmounts.
  useEffect(() => {
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [locationKey, token]);

  async function previewRoute() {
    if (
      !origin ||
      !destination ||
      !token ||
      !canPreview
    ) {
      return;
    }

    requestRef.current?.abort();

    const controller = new AbortController();

    requestRef.current = controller;

    setState({
      route: null,
      isLoading: true,
      error: null,
    });

    try {
      const response = await getRoadRoute(
        origin,
        destination,
        token,
        controller.signal,
      );

      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      const route = response.data.route;

      if (
        routeToMapCoordinates(route.geometry)
          .length < 2 ||
        !Number.isFinite(route.distanceMeters) ||
        route.distanceMeters <= 0 ||
        !Number.isFinite(route.durationSeconds) ||
        route.durationSeconds <= 0
      ) {
        throw new Error('Invalid road route');
      }

      setState({
        route,
        isLoading: false,
        error: null,
      });
    } catch {
      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setState({
        route: null,
        isLoading: false,
        error:
          'Road route is currently unavailable. You can continue without a road-route preview.',
      });
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
      }
    }
  }

  const currentState =
    canPreview && !locationsChanged
      ? state
      : initialState;

  return {
    canPreview,
    previewRoute,
    route: currentState.route,
    isLoading: currentState.isLoading,
    error: currentState.error,
  };
}