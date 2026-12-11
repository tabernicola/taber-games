const ES_COPY = {
  title: "Tu cuenta",
  description: "Gestiona tu nombre de jugador y la seguridad de tu cuenta.",
  profileTitle: "Nombre de jugador",
  nameLabel: "Nombre",
  nameHint: "Se usará en tus próximas puntuaciones. Las ya publicadas conservarán su nombre.",
  saveName: "Guardar nombre",
  saving: "Guardando…",
  nameSaved: "Nombre actualizado.",
  nameRequired: "Escribe un nombre.",
  nameTooLong: "El nombre no puede superar los 24 caracteres.",
  email: "Correo electrónico",
  passwordTitle: "Cambiar contraseña",
  currentPassword: "Contraseña actual",
  newPassword: "Nueva contraseña",
  confirmPassword: "Repite la nueva contraseña",
  changePassword: "Cambiar contraseña",
  passwordSaved: "Contraseña actualizada.",
  currentRequired: "Escribe tu contraseña actual.",
  passwordTooShort: "La nueva contraseña debe tener al menos 6 caracteres.",
  passwordMismatch: "Las nuevas contraseñas no coinciden.",
  googlePassword:
    "Esta cuenta inicia sesión con Google. Gestiona su contraseña desde tu cuenta de Google.",
  saveError: "No se pudo guardar. Inténtalo de nuevo.",
  passwordError:
    "No se pudo cambiar la contraseña. Comprueba la contraseña actual e inténtalo de nuevo.",
};

export type AccountCopy = typeof ES_COPY;

const TX: Record<string, AccountCopy> = {
  es: ES_COPY,
  en: {
    title: "Your account",
    description: "Manage your player name and account security.",
    profileTitle: "Player name",
    nameLabel: "Name",
    nameHint:
      "It will be used for your future scores. Published scores will keep their existing name.",
    saveName: "Save name",
    saving: "Saving…",
    nameSaved: "Name updated.",
    nameRequired: "Enter a name.",
    nameTooLong: "The name cannot exceed 24 characters.",
    email: "Email address",
    passwordTitle: "Change password",
    currentPassword: "Current password",
    newPassword: "New password",
    confirmPassword: "Repeat the new password",
    changePassword: "Change password",
    passwordSaved: "Password updated.",
    currentRequired: "Enter your current password.",
    passwordTooShort: "The new password must be at least 6 characters long.",
    passwordMismatch: "The new passwords do not match.",
    googlePassword:
      "This account signs in with Google. Manage its password from your Google account.",
    saveError: "Could not save. Please try again.",
    passwordError: "Could not change the password. Check your current password and try again.",
  },
  eus: {
    title: "Zure kontua",
    description: "Kudeatu jokalari-izena eta zure kontuaren segurtasuna.",
    profileTitle: "Jokalari-izena",
    nameLabel: "Izena",
    nameHint:
      "Hurrengo puntuazioetarako erabiliko da. Argitaratutakoek jatorrizko izena mantenduko dute.",
    saveName: "Gorde izena",
    saving: "Gordetzen…",
    nameSaved: "Izena eguneratuta.",
    nameRequired: "Idatzi izen bat.",
    nameTooLong: "Izenak ezin ditu 24 karaktere baino gehiago izan.",
    email: "Helbide elektronikoa",
    passwordTitle: "Aldatu pasahitza",
    currentPassword: "Uneko pasahitza",
    newPassword: "Pasahitz berria",
    confirmPassword: "Errepikatu pasahitz berria",
    changePassword: "Aldatu pasahitza",
    passwordSaved: "Pasahitza eguneratuta.",
    currentRequired: "Idatzi uneko pasahitza.",
    passwordTooShort: "Pasahitz berriak gutxienez 6 karaktere izan behar ditu.",
    passwordMismatch: "Pasahitz berriek ez dute bat egiten.",
    googlePassword:
      "Kontu honek Google bidez hasten du saioa. Kudeatu pasahitza zure Google kontutik.",
    saveError: "Ezin izan da gorde. Saiatu berriro.",
    passwordError: "Ezin izan da pasahitza aldatu. Egiaztatu uneko pasahitza eta saiatu berriro.",
  },
};

/** Return the localized copy for a language URL segment. */
export function getAccountCopy(lang: string): AccountCopy {
  return TX[lang] ?? TX.es;
}
