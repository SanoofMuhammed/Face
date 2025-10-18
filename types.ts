
export interface BoundingBox {
  box: [number, number, number, number]; // x_min, y_min, x_max, y_max (percentages)
  id: string;
}

export interface DetectionResponse {
  people: BoundingBox[];
}
