export interface CuaAccessibilityNode {
  role: string;
  name: string;
  bounds?: { x: number; y: number; width: number; height: number };
  sensitive?: boolean;
}
export interface CuaAccessibilityProvider {
  inspect(signal?: AbortSignal): Promise<CuaAccessibilityNode[]>;
}
