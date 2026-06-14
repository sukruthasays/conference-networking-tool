import api from './api';
import type { FloorPlanData } from '../types/index';

export const floorplanService = {
  getFloorPlan: async (eventId: string): Promise<FloorPlanData> => {
    const response = await api.get<{ floorPlan: FloorPlanData }>(
      `/api/events/${eventId}/floorplan`
    );
    return response.data.floorPlan;
  },
};
