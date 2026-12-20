export interface ServiceSpecialistSummary {
  id: string;
  fullName: string;
}

export interface ServiceListItem {
  id: string;
  name: string;
  description: string;
  category: string;
  durationMinutes: number;
  price: number;
  colorTag: string;
  isActive: boolean;
  sortOrder: number;
  specialists: ServiceSpecialistSummary[];
  createdAt: string;
  updatedAt: string;
}
