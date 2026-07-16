package com.fincontrol.model;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Modelo de Conta Bancária
 */
public class BankAccount {
    private String id;
    private String name;
    private String bankName;
    private String accountType; // checking, savings, credit_card, investment, cash
    private BigDecimal initialBalance;
    private BigDecimal currentBalance;
    private BigDecimal creditLimit;
    private Integer closingDay;
    private Integer dueDay;
    private String owner; // fabricio, raquel ou ambos
    private String color;
    private boolean active;
    private LocalDateTime createdAt;
    
    public BankAccount() {}
    
    // Getters e Setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    
    public String getBankName() { return bankName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    
    public String getAccountType() { return accountType; }
    public void setAccountType(String accountType) { this.accountType = accountType; }
    
    public BigDecimal getInitialBalance() { return initialBalance; }
    public void setInitialBalance(BigDecimal initialBalance) { this.initialBalance = initialBalance; }
    
    public BigDecimal getCurrentBalance() { return currentBalance; }
    public void setCurrentBalance(BigDecimal currentBalance) { this.currentBalance = currentBalance; }
    
    public BigDecimal getCreditLimit() { return creditLimit; }
    public void setCreditLimit(BigDecimal creditLimit) { this.creditLimit = creditLimit; }
    
    public Integer getClosingDay() { return closingDay; }
    public void setClosingDay(Integer closingDay) { this.closingDay = closingDay; }
    
    public Integer getDueDay() { return dueDay; }
    public void setDueDay(Integer dueDay) { this.dueDay = dueDay; }
    
    public String getOwner() { return owner; }
    public void setOwner(String owner) { this.owner = owner; }
    
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    
    public String getAccountTypeLabel() {
        switch (accountType) {
            case "checking": return "Conta Corrente";
            case "savings": return "Poupança";
            case "credit_card": return "Cartão de Crédito";
            case "investment": return "Investimento";
            case "cash": return "Dinheiro";
            default: return accountType;
        }
    }
}
