import { useMutation } from "@tanstack/react-query";
import { UserRound, UsersRound } from "lucide-react";
import { useState } from "react";
import { UiBadge, UiButton, UiCard, UiInput, UiSectionHeading, UiSelect } from "@/components/ui";
import { searchProjectAccounts, type IndividualProjectRole, type ProjectAccessUser } from "@/lib/api";
import type { Translator } from "@/lib/i18n";
import { formatAccessSource, formatAccessType, formatRoleLabel } from "@/pages/workspace/access";

type Props = {
  projectId: string;
  users: ProjectAccessUser[];
  canManageProject: boolean;
  onSetIndividualRole: (userId: string, role: IndividualProjectRole | null) => Promise<void>;
  t: Translator;
};

export function ProjectAccessUsersCard({ projectId, users, canManageProject, onSetIndividualRole, t }: Props) {
  const [term, setTerm] = useState("");
  const [grantRole, setGrantRole] = useState<IndividualProjectRole>("ReadOnly");
  const search = useMutation({
    mutationFn: (prefix: string) => searchProjectAccounts(projectId, prefix),
  });
  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: IndividualProjectRole | null }) =>
      onSetIndividualRole(userId, role),
  });
  const accounts = search.data?.accounts;
  const individualGrants = new Set(users.filter((user) => user.individual_role).map((user) => user.user_id));
  const termLength = Array.from(term.trim()).length;
  const roleOptions = (
    <>
      <option value="ReadOnly">{t("settings.individualRoleView")}</option>
      <option value="ReadWrite">{t("settings.individualRoleEdit")}</option>
    </>
  );

  return (
    <UiCard className="settings-section-card" contentLayout="column gap:md pad:md align:horizontal-stretch">
      <UiSectionHeading icon={<UsersRound size={18} aria-hidden />} title={t("settings.projectUsers")} />
      {canManageProject && (
        <>
          <form
            className="settings-individual-access-controls"
            onSubmit={(event) => {
              event.preventDefault();
              if (termLength >= 2 && termLength <= 128 && !search.isPending) search.mutate(term.trim());
            }}
          >
            <UiInput
              aria-label={t("settings.searchAccounts")}
              label={t("settings.searchAccounts")}
              placeholder={t("settings.searchAccountsPlaceholder")}
              value={term}
              maxLength={128}
              disabled={search.isPending}
              onChange={(event) => {
                setTerm(event.target.value);
                search.reset();
              }}
            />
            <UiButton type="submit" size="sm" disabled={termLength < 2 || termLength > 128 || search.isPending}>
              {t("settings.searchAccountsButton")}
            </UiButton>
          </form>
          {search.error && <small role="alert">{search.error.message}</small>}
          {changeRole.error && <small role="alert">{changeRole.error.message}</small>}
          {accounts && accounts.length > 0 && (
            <>
              <UiSelect
                aria-label={t("settings.newIndividualRole")}
                label={t("settings.newIndividualRole")}
                value={grantRole}
                onChange={(event) => setGrantRole(event.target.value === "ReadWrite" ? "ReadWrite" : "ReadOnly")}
              >
                {roleOptions}
              </UiSelect>
              <div className="settings-user-list">
                {accounts.map((account) => (
                  <div className="settings-user-card" key={account.user_id}>
                    <span className="settings-user-avatar"><UserRound size={16} aria-hidden /></span>
                    <span className="settings-user-copy">
                      <strong>{account.display_name || account.email}</strong>
                      <small>{account.email}</small>
                    </span>
                    <UiButton
                      type="button"
                      size="sm"
                      disabled={changeRole.isPending || individualGrants.has(account.user_id)}
                      aria-label={t("settings.grantIndividualAccessFor", { email: account.email })}
                      onClick={() => changeRole.mutate({ userId: account.user_id, role: grantRole })}
                    >
                      {t(individualGrants.has(account.user_id) ? "settings.individualAccessGranted" : "settings.grantIndividualAccess")}
                    </UiButton>
                  </div>
                ))}
              </div>
            </>
          )}
          {accounts?.length === 0 && <small role="status">{t("settings.noMatchingAccounts")}</small>}
        </>
      )}
      {users.length > 0 ? (
        <div className="settings-user-list">
          {users.map((user) => (
            <div className="settings-user-card" key={user.user_id}>
              <span className="settings-user-avatar"><UserRound size={16} aria-hidden /></span>
              <span className="settings-user-copy">
                <strong>{user.display_name || user.email}</strong>
                <small>{user.email}</small>
                <small>{formatAccessType(user.access_type, user.role, t)}</small>
              </span>
              <UiBadge>{formatRoleLabel(user.role, t)}</UiBadge>
              <small className="settings-user-source">
                {user.sources.map((source) => formatAccessSource(source, t)).join(", ")}
              </small>
              {canManageProject && user.individual_role && (
                <div className="settings-user-source settings-individual-access-controls">
                  <UiSelect
                    aria-label={t("settings.individualRoleFor", { email: user.email })}
                    label={t("settings.individualRole")}
                    disabled={changeRole.isPending}
                    value={user.individual_role}
                    onChange={(event) => changeRole.mutate({
                      userId: user.user_id,
                      role: event.target.value === "ReadWrite" ? "ReadWrite" : "ReadOnly",
                    })}
                  >
                    {roleOptions}
                  </UiSelect>
                  <UiButton
                    type="button"
                    size="sm"
                    disabled={changeRole.isPending}
                    aria-label={t("settings.removeIndividualAccessFor", { email: user.email })}
                    onClick={() => changeRole.mutate({ userId: user.user_id, role: null })}
                  >
                    {t("settings.removeIndividualAccess")}
                  </UiButton>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <small className="settings-empty-copy">{t("settings.noUsers")}</small>
      )}
    </UiCard>
  );
}
