import { BackupEnvelope } from '../models/schema.models';
export interface SyncProvider {
  readonly id: string;
  readonly displayName: string;
  readonly status: 'local' | 'unavailable' | 'connected' | 'disconnected';
  readonly availableInPhase2?: boolean;
  isConfigured(): boolean;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  push(envelope: BackupEnvelope): Promise<void>;
  pull(): Promise<BackupEnvelope | null>;
}
