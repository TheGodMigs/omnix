'use client';

import { useCallback, useRef, useState } from 'react';
import {
  PlannerWorkspace,
  type BusinessPlanData,
  type ExportFormat,
  type Intake,
  type PlanSection,
  type PlannerAllowance,
} from '@/modules/planner';
import { saveProjectData } from './actions';
import { exportProject } from './model';
import { ProjectActions } from './project-actions';
import { SaveStatus, type EditorProject } from './project-editor';
import { useAutosave } from './use-autosave';

/** A business-plan project: project actions, then the planner (answers autosave). */
export function BusinessPlanEditor({
  project,
  data,
  sections,
  allowance,
  aiAvailable,
  exports,
}: {
  project: EditorProject;
  data: BusinessPlanData;
  sections: PlanSection[];
  allowance: PlannerAllowance | null;
  aiAvailable: boolean;
  exports: ExportFormat[];
}) {
  const save = useCallback(
    (input: { expectedUpdatedAt: string; data: BusinessPlanData }) =>
      saveProjectData({ id: project.id, ...input }),
    [project.id],
  );
  const { status, change, retry, setVersion, currentVersion } = useAutosave(
    save,
    project.updatedAt,
  );
  const [intake, setIntake] = useState(data.intake);
  const latest = useRef(data);
  const latestSections = useRef(sections);

  const onIntakeChange = useCallback(
    (next: Intake) => {
      setIntake(next);
      latest.current = { ...latest.current, intake: next };
      change(latest.current);
    },
    [change],
  );
  const onSectionsChange = useCallback((next: PlanSection[]) => {
    latestSections.current = next;
  }, []);

  // The JSON export carries the answers and the sections' text.
  const getExport = useCallback(
    (title: string) => ({
      ...exportProject({
        id: project.id,
        type: project.type,
        title,
        data: latest.current,
        schema_version: project.schemaVersion,
        archived_at: null,
        created_at: project.createdAt,
        updated_at: currentVersion(),
      }),
      sections: latestSections.current
        .filter((s) => s.content.trim() || s.locked)
        .map((s) => ({ key: s.key, content: s.content, locked: s.locked })),
    }),
    [project.id, project.type, project.schemaVersion, project.createdAt, currentVersion],
  );

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-3">
        <ProjectActions project={project} onVersion={setVersion} getExport={getExport} />
        <SaveStatus status={status} onRetry={retry} announce />
      </div>
      <PlannerWorkspace
        projectId={project.id}
        intake={intake}
        onIntakeChange={onIntakeChange}
        intakeSaving={status === 'pending' || status === 'saving'}
        sections={sections}
        onSectionsChange={onSectionsChange}
        allowance={allowance}
        aiAvailable={aiAvailable && status !== 'conflict'}
        exports={exports}
      />
    </div>
  );
}
