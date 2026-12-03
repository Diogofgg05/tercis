import {Input} from '../../components/Input';
/**
 * Componentes Reutilizáveis para o Sistema de Chat
 */

import React from 'react';
import {
  X,
  AlertCircle,
  CheckCircle2,
  Info,
  AlertTriangle,
  Send,
  Search,
} from 'lucide-react';
import {
  IconButtonProps,
  SearchInputProps,
  ModalProps,
  ConfirmDialogProps,
  ToastContainerProps,
  Toast,
  ToastType,
} from './types';

/**
 * Componente de Botão com Ícone
 */
export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  onClick,
  title,
  variant = 'default',
  size = 'md',
  disabled = false,
  className = '',
}) => {
  const variantClasses: Record<string, string> = {
    default: 'hover:bg-surface-muted dark:hover:bg-inverse',
    primary: 'hover:bg-selected-soft dark:hover:bg-primary text-primary dark:text-primary',
    danger: 'hover:bg-danger-soft dark:hover:bg-danger text-danger-ink dark:text-danger-ink',
    success: 'hover:bg-selected-soft dark:hover:bg-success text-success-ink dark:text-success-ink',
  };

  const sizeClasses: Record<string, string> = {
    sm: 'p-1 text-sm',
    md: 'p-2 text-base',
    lg: 'p-3 text-lg',
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`
        rounded-lg transition-colors duration-200
        disabled:opacity-50 disabled:cursor-not-allowed
        ${variantClasses[variant]}
        ${sizeClasses[size]}
        ${className}
      `}
    >
      {icon}
    </button>
  );
};

/**
 * Componente de Input de Pesquisa
 */
export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Pesquisar...',
  className = '',
}) => {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="absolute left-3 w-4 h-4 text-subtle pointer-events-none" />
      <Input bare
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="
          w-full pl-10 pr-4 py-2
          bg-surface-subtle dark:bg-inverse
          text-ink dark:text-on-primary-muted
          placeholder-muted dark:placeholder-subtle
          rounded-lg border border-border dark:border-border-control
          focus:outline-none focus:ring-2 focus:ring-primary
          transition-colors duration-200
        "
      />
    </div>
  );
};

/**
 * Componente de Modal
 */
export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  children,
  size = 'md',
}) => {
  if (!open) return null;

  const sizeClasses: Record<string, string> = {
    sm: 'w-96',
    md: 'w-[500px]',
    lg: 'w-[700px]',
    xl: 'w-[900px]',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="fixed inset-0 bg-overlay/50 cursor-pointer"
        onClick={onClose}
        role="presentation"
      />
      <div className={`relative bg-surface dark:bg-inverse rounded-lg shadow-xl ${sizeClasses[size]}`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-border dark:border-border-control">
          <h2 className="text-lg font-semibold text-ink dark:text-on-primary-muted">{title}</h2>
          <button
            onClick={onClose}
            className="text-muted hover:text-ink dark:text-subtle dark:hover:text-on-primary-muted transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-4 max-h-[calc(100vh-200px)] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
};

/**
 * Componente de Diálogo de Confirmação
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="fixed inset-0 bg-overlay/50 cursor-pointer"
        onClick={onCancel}
        role="presentation"
      />
      <div className="relative bg-surface dark:bg-inverse rounded-lg shadow-xl w-96 p-6">
        <h2 className="text-lg font-semibold text-ink dark:text-on-primary-muted mb-3">
          {title}
        </h2>
        <p className="text-muted dark:text-subtle mb-6">{message}</p>
        <div className="flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="
              px-4 py-2 rounded-lg
              bg-surface-subtle dark:bg-inverse
              text-ink dark:text-on-primary-muted
              hover:bg-surface-muted dark:hover:bg-disabled
              transition-colors duration-200
            "
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="
              px-4 py-2 rounded-lg
              bg-primary text-on-primary
              hover:bg-primary
              transition-colors duration-200
            "
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Componente Individual de Toast
 */
const ToastItem: React.FC<{
  toast: Toast;
  onRemove: (id: string) => void;
}> = ({ toast, onRemove }) => {
  const typeConfig: Record<ToastType, { icon: React.ReactNode; bgColor: string; textColor: string }> = {
    success: {
      icon: <CheckCircle2 className="w-5 h-5" />,
      bgColor: 'bg-selected-soft dark:bg-success/20',
      textColor: 'text-success-ink dark:text-on-primary-muted',
    },
    error: {
      icon: <AlertCircle className="w-5 h-5" />,
      bgColor: 'bg-danger-soft dark:bg-danger/20',
      textColor: 'text-danger-ink dark:text-on-primary-muted',
    },
    warning: {
      icon: <AlertTriangle className="w-5 h-5" />,
      bgColor: 'bg-warning-soft dark:bg-warning/20',
      textColor: 'text-warning-ink dark:text-on-primary-muted',
    },
    info: {
      icon: <Info className="w-5 h-5" />,
      bgColor: 'bg-selected-soft dark:bg-primary/20',
      textColor: 'text-primary dark:text-on-primary-muted',
    },
  };

  const config = typeConfig[toast.type];

  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-lg ${config.bgColor} ${config.textColor}`}>
      {config.icon}
      <span className="flex-1">{toast.message}</span>
      <button
        onClick={() => onRemove(toast.id)}
        className="text-opacity-50 hover:text-opacity-100 transition-opacity"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

/**
 * Contenedor de Toasts
 */
export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, removeToast }) => {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-md">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onRemove={removeToast} />
      ))}
    </div>
  );
};

/**
 * Componente de Botão Flutuante para Input
 */
export const FloatingActionButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
}> = ({ onClick, disabled = false, icon = <Send className="w-5 h-5" /> }) => {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="
        p-2 rounded-full
        bg-primary hover:bg-primary disabled:bg-disabled
        text-on-primary transition-colors duration-200
      "
    >
      {icon}
    </button>
  );
};

/**
 * Componente de Badge
 */
export const Badge: React.FC<{
  label: string;
  variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'warning';
  size?: 'sm' | 'md' | 'lg';
}> = ({ label, variant = 'primary', size = 'sm' }) => {
  const variantClasses: Record<string, string> = {
    primary: 'bg-selected-soft text-primary dark:bg-primary/30 dark:text-primary',
    secondary: 'bg-surface-subtle text-ink dark:bg-inverse dark:text-on-primary-muted',
    success: 'bg-selected-soft text-success-ink dark:bg-success/30 dark:text-success-ink',
    danger: 'bg-danger-soft text-danger-ink dark:bg-danger/30 dark:text-danger-ink',
    warning: 'bg-warning-soft text-warning-ink dark:bg-warning/30 dark:text-warning-ink',
  };

  const sizeClasses: Record<string, string> = {
    sm: 'px-2 py-1 text-xs',
    md: 'px-3 py-1 text-sm',
    lg: 'px-4 py-2 text-base',
  };

  return (
    <span className={`rounded-full font-medium ${variantClasses[variant]} ${sizeClasses[size]}`}>
      {label}
    </span>
  );
};

/**
 * Componente de Avatar
 */
export const Avatar: React.FC<{
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
  online?: boolean;
}> = ({ name, src, size = 'md', online = false }) => {
  const sizeClasses: Record<string, string> = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
  };

  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

  return (
    <div className={`relative ${sizeClasses[size]}`}>
      {src ? (
        <img
          src={src}
          alt={name}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <div className="w-full h-full rounded-full bg-gradient-to-br from-primary to-primary flex items-center justify-center text-on-primary font-semibold">
          {initials}
        </div>
      )}
      {online && (
        <div className="absolute bottom-0 right-0 w-3 h-3 bg-success rounded-full border-2 border-on-primary dark:border-border-control" />
      )}
    </div>
  );
};

/**
 * Componente de Indicador de Digitação
 */
export const TypingIndicator: React.FC = () => {
  return (
    <div className="flex items-center gap-1">
      <div className="w-2 h-2 bg-disabled rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
      <div className="w-2 h-2 bg-disabled rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
      <div className="w-2 h-2 bg-disabled rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  );
};

/**
 * Componente de Carregamento
 */
export const Loader: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const sizeClasses: Record<string, string> = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  };

  return (
    <div className={`${sizeClasses[size]} border-4 border-border dark:border-border-control border-t-blue-500 rounded-full animate-spin`} />
  );
};
