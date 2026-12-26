/**
 * This file is generated. Do not edit manually.
 * Run `pnpm generate:api` to regenerate it.
 */

export const validationConstraints = {
  "CreateTagRequest": {
    "name": {
      "maxLength": 50
    }
  },
  "CreateQuoteSelectionRequest": {
    "selectedText": {
      "minLength": 1
    },
    "tagNames": {
      "maxItems": 20
    },
    "newTagName": {
      "maxLength": 50
    }
  },
  "AddTagRequest": {
    "name": {
      "maxLength": 50
    }
  },
  "RegisterRequest": {
    "email": {
      "maxLength": 255
    },
    "password": {
      "minLength": 15,
      "maxLength": 128
    }
  },
  "PasswordChangeRequest": {
    "currentPassword": {
      "minLength": 1
    },
    "newPassword": {
      "minLength": 15,
      "maxLength": 128
    }
  },
  "PasswordResetRequestRequest": {
    "email": {
      "maxLength": 255
    }
  },
  "PasswordResetConfirmRequest": {
    "token": {
      "maxLength": 200
    },
    "newPassword": {
      "minLength": 15,
      "maxLength": 128
    }
  },
  "LoginRequest": {
    "email": {
      "maxLength": 255
    },
    "password": {
      "minLength": 1
    }
  },
  "EmailVerificationConfirmRequest": {
    "token": {
      "maxLength": 200
    }
  },
  "AccountDeletionRequest": {
    "currentPassword": {
      "minLength": 1
    }
  },
  "AdminLoginRequest": {
    "email": {
      "maxLength": 255
    },
    "password": {
      "minLength": 1
    },
    "code": {
      "maxLength": 64
    }
  },
  "RenameTagRequest": {
    "name": {
      "maxLength": 50
    }
  },
  "UpdateQuoteCommentRequest": {
    "comment": {
      "maxLength": 2000
    }
  },
  "list_1": {
    "q": {
      "maxLength": 500
    }
  },
  "search": {
    "q": {
      "minLength": 2,
      "maxLength": 500
    }
  },
  "overview": {
    "q": {
      "minLength": 2,
      "maxLength": 500
    }
  },
  "timeline": {
    "q": {
      "maxLength": 500
    }
  }
} as const
