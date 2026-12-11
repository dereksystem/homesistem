import { createContext, useContext, useMemo, useState } from "react";

const PatientContext = createContext(null);

/** Guarda o paciente ativo da sessão do enfermeiro (persiste no localStorage). */
export function PatientProvider({ children }) {
  const [paciente, setPacienteState] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("homecare_paciente") || "null");
    } catch {
      return null;
    }
  });

  function setPaciente(p) {
    setPacienteState(p);
    if (p) localStorage.setItem("homecare_paciente", JSON.stringify(p));
    else localStorage.removeItem("homecare_paciente");
  }

  const valor = useMemo(() => ({ paciente, setPaciente }), [paciente]);
  return <PatientContext.Provider value={valor}>{children}</PatientContext.Provider>;
}

export function usePaciente() {
  const ctx = useContext(PatientContext);
  if (!ctx) throw new Error("usePaciente deve ser usado dentro de <PatientProvider>");
  return ctx;
}
