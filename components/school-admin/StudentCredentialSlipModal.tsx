"use client";

import React from "react";
import {
  MemberCredentialSlipData,
  MemberCredentialSlipModal,
} from "./MemberCredentialSlipModal";

export type StudentCredentialSlipData = MemberCredentialSlipData;

export function StudentCredentialSlipModal({
  open,
  onClose,
  slip,
  studentIdLabel = "Admission / ID No",
  onResetPassword,
}: {
  open: boolean;
  onClose: () => void;
  slip: StudentCredentialSlipData | null;
  studentIdLabel?: string;
  onResetPassword?: (userId: string) => Promise<StudentCredentialSlipData | void>;
}) {
  return (
    <MemberCredentialSlipModal
      open={open}
      onClose={onClose}
      slip={slip}
      variant="student"
      idLabel={studentIdLabel}
      onResetPassword={onResetPassword}
    />
  );
}
