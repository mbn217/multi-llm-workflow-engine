import { randomUUID } from "node:crypto";

export interface WorkflowState {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  originalInput: string;
  context?: string;
  clarifications: string[];
  plan?: string;
  implementation?: string;
  review?: string;
  model?: string;
  isJiraTicket: boolean;
  complexityScore: number;
}

class StateManager {
  private readonly store = new Map<string, WorkflowState>();

  create(originalInput: string, context?: string): WorkflowState {
    const state: WorkflowState = {
      id: randomUUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
      originalInput,
      context,
      clarifications: [],
      isJiraTicket: false,
      complexityScore: 0,
    };
    this.store.set(state.id, state);
    return state;
  }

  get(id: string): WorkflowState | undefined {
    return this.store.get(id);
  }

  update(id: string, patch: Partial<Omit<WorkflowState, "id" | "createdAt">>): WorkflowState {
    const existing = this.store.get(id);
    if (!existing) {
      throw new Error(`WorkflowState not found: ${id}`);
    }
    const updated: WorkflowState = { ...existing, ...patch, updatedAt: new Date() };
    this.store.set(id, updated);
    return updated;
  }

  delete(id: string): boolean {
    return this.store.delete(id);
  }

  list(): WorkflowState[] {
    return Array.from(this.store.values());
  }
}

// Singleton instance used across the process lifetime.
export const stateManager = new StateManager();
